"""
MAIN FASTAPI APPLICATION
========================
Entry point of the backend. Sets up API routes, middleware, and serves frontend files.
Supports both logged-in users and guest checkout with order tracking.
"""

from fastapi import FastAPI, Depends, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
from datetime import datetime, timedelta
import os
import uuid

from database import engine, get_db, Base, SessionLocal
from models import User, Product, CartItem, Order, OrderItem, OrderStatusHistory, OrderStatus
from schemas import (
    UserCreate, UserLogin, UserResponse,
    ProductCreate, ProductResponse,
    CartItemAdd, CartItemUpdate, CartItemResponse, CartResponse,
    CheckoutRequest, GuestCheckoutRequest, OrderResponse, OrderItemResponse,
    OrderStatusUpdate, TrackingResponse, TrackingRequest
)

# Create all database tables
Base.metadata.create_all(bind=engine)

# Initialize FastAPI app
app = FastAPI(
    title="ShopEase - Ecommerce API",
    description="A modern ecommerce platform API",
    version="2.0.0"
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# HELPER FUNCTIONS
# ============================================================

def get_current_user(request: Request, db: Session = Depends(get_db)) -> Optional[User]:
    """Get the current user from session cookie. Returns None if not logged in."""
    user_id = request.cookies.get("user_id")
    if not user_id:
        return None
    try:
        user = db.query(User).filter(User.id == int(user_id)).first()
        return user
    except (ValueError, TypeError):
        return None


def get_guest_id(request: Request, response: Response) -> str:
    """
    Get existing guest_id from cookie, or create a new one and set it.
    This is the single source of truth — ensures the cookie and the
    in-flight guest_id are always the same value.
    """
    guest_id = request.cookies.get("guest_id")
    if not guest_id:
        guest_id = str(uuid.uuid4())
        response.set_cookie(
            key="guest_id", value=guest_id,
            httponly=False, max_age=86400 * 30
        )
    return guest_id


def get_cart_items(db: Session, user_id=None, guest_id=None):
    """Get cart items for a user or guest."""
    query = db.query(CartItem)
    if user_id:
        query = query.filter(CartItem.user_id == user_id)
    elif guest_id:
        query = query.filter(CartItem.guest_id == guest_id)
    else:
        return []
    return query.all()


def build_cart_response(cart_items: list, db: Session) -> dict:
    """Build a cart response from cart items using the existing session."""
    total = 0.0
    item_count = 0
    items_with_product = []

    for item in cart_items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        if product:
            item_total = product.price * item.quantity
            total += item_total
            item_count += item.quantity
            items_with_product.append({
                "id": item.id,
                "product_id": item.product_id,
                "quantity": item.quantity,
                "product": product
            })

    return {
        "items": items_with_product,
        "total": round(total, 2),
        "item_count": item_count
    }


# ============================================================
# FRONTEND ROUTES
# ============================================================

@app.get("/", response_class=HTMLResponse)
async def serve_home():
    return FileResponse("../frontend/index.html")

@app.get("/products", response_class=HTMLResponse)
async def serve_products_page():
    return FileResponse("../frontend/products.html")

@app.get("/product/{product_id}", response_class=HTMLResponse)
async def serve_product_detail_page():
    return FileResponse("../frontend/product-detail.html")

@app.get("/cart", response_class=HTMLResponse)
async def serve_cart_page():
    return FileResponse("../frontend/cart.html")

@app.get("/checkout", response_class=HTMLResponse)
async def serve_checkout_page():
    return FileResponse("../frontend/checkout.html")

@app.get("/orders", response_class=HTMLResponse)
async def serve_orders_page():
    return FileResponse("../frontend/orders.html")

@app.get("/order/{order_id}", response_class=HTMLResponse)
async def serve_order_detail_page():
    return FileResponse("../frontend/order-detail.html")

@app.get("/login", response_class=HTMLResponse)
async def serve_login_page():
    return FileResponse("../frontend/login.html")

@app.get("/register", response_class=HTMLResponse)
async def serve_register_page():
    return FileResponse("../frontend/register.html")

@app.get("/admin", response_class=HTMLResponse)
async def serve_admin_page():
    return FileResponse("../frontend/admin.html")

# Serve CSS and JS files
app.mount("/static", StaticFiles(directory="../frontend/static"), name="static")


# ============================================================
# AUTH API ROUTES
# ============================================================

@app.post("/api/auth/register")
async def register(user: UserCreate, db: Session = Depends(get_db)):
    existing = db.query(User).filter(
        (User.username == user.username) | (User.email == user.email)
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Username or email already exists")

    import hashlib
    hashed = hashlib.sha256(user.password.encode()).hexdigest()

    db_user = User(
        username=user.username,
        email=user.email,
        full_name=user.full_name,
        hashed_password=hashed,
        phone=user.phone,
        address=user.address,
        city=user.city
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)

    return {"message": "Account created successfully", "user_id": db_user.id}


@app.post("/api/auth/login")
async def login(user: UserLogin, db: Session = Depends(get_db)):
    import hashlib
    hashed = hashlib.sha256(user.password.encode()).hexdigest()

    db_user = db.query(User).filter(
        User.username == user.username,
        User.hashed_password == hashed
    ).first()

    if not db_user:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    response = JSONResponse(content={
        "message": "Login successful",
        "user": {
            "id": db_user.id,
            "username": db_user.username,
            "email": db_user.email,
            "full_name": db_user.full_name
        }
    })
    response.set_cookie(key="user_id", value=str(db_user.id), httponly=False)
    return response


@app.post("/api/auth/logout")
async def logout():
    response = JSONResponse(content={"message": "Logged out"})
    response.delete_cookie("user_id")
    return response


@app.get("/api/auth/me")
async def get_me(request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    if not user:
        raise HTTPException(status_code=401, detail="Not logged in")
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "full_name": user.full_name
    }


# ============================================================
# GUEST SESSION
# ============================================================

@app.get("/api/guest/session")
async def get_guest_session(request: Request, response: Response):
    """Get or create a guest session."""
    guest_id = get_guest_id(request, response)
    return {"guest_id": guest_id}


# ============================================================
# PRODUCT API ROUTES
# ============================================================

@app.get("/api/products")
async def get_products(
    category: str = None,
    search: str = None,
    db: Session = Depends(get_db)
):
    query = db.query(Product)

    if category:
        query = query.filter(Product.category == category)
    if search:
        query = query.filter(Product.name.ilike(f"%{search}%"))

    products = query.order_by(Product.created_at.desc()).all()
    return products


@app.get("/api/products/{product_id}")
async def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


@app.get("/api/categories")
async def get_categories(db: Session = Depends(get_db)):
    categories = db.query(Product.category).distinct().filter(Product.category != None).all()
    return [c[0] for c in categories]


# ============================================================
# CART API ROUTES (supports both user and guest)
# ============================================================

@app.get("/api/cart")
async def get_cart(request: Request, response: Response, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    guest_id = get_guest_id(request, response)

    if user:
        cart_items = get_cart_items(db, user_id=user.id)
    else:
        cart_items = get_cart_items(db, guest_id=guest_id)

    return build_cart_response(cart_items, db)


@app.post("/api/cart")
async def add_to_cart(
    cart_item: CartItemAdd,
    request: Request,
    response: Response,
    db: Session = Depends(get_db)
):
    product = db.query(Product).filter(Product.id == cart_item.product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    if product.stock < cart_item.quantity:
        raise HTTPException(status_code=400, detail="Insufficient stock")

    user = get_current_user(request, db)
    guest_id = get_guest_id(request, response)

    # Find existing cart item
    query = db.query(CartItem).filter(CartItem.product_id == cart_item.product_id)
    if user:
        query = query.filter(CartItem.user_id == user.id)
    else:
        query = query.filter(CartItem.guest_id == guest_id)

    existing = query.first()

    if existing:
        existing.quantity += cart_item.quantity
    else:
        new_item = CartItem(
            user_id=user.id if user else None,
            guest_id=None if user else guest_id,
            product_id=cart_item.product_id,
            quantity=cart_item.quantity
        )
        db.add(new_item)

    db.commit()
    return {"message": "Item added to cart"}


@app.put("/api/cart/{item_id}")
async def update_cart_item(
    item_id: int,
    update: CartItemUpdate,
    request: Request,
    response: Response,
    db: Session = Depends(get_db)
):
    user = get_current_user(request, db)
    guest_id = get_guest_id(request, response)

    query = db.query(CartItem).filter(CartItem.id == item_id)
    if user:
        query = query.filter(CartItem.user_id == user.id)
    else:
        query = query.filter(CartItem.guest_id == guest_id)

    item = query.first()
    if not item:
        raise HTTPException(status_code=404, detail="Cart item not found")

    if update.quantity <= 0:
        db.delete(item)
    else:
        item.quantity = update.quantity

    db.commit()
    return {"message": "Cart updated"}


@app.delete("/api/cart/{item_id}")
async def remove_from_cart(
    item_id: int,
    request: Request,
    response: Response,
    db: Session = Depends(get_db)
):
    user = get_current_user(request, db)
    guest_id = get_guest_id(request, response)

    query = db.query(CartItem).filter(CartItem.id == item_id)
    if user:
        query = query.filter(CartItem.user_id == user.id)
    else:
        query = query.filter(CartItem.guest_id == guest_id)

    item = query.first()
    if not item:
        raise HTTPException(status_code=404, detail="Cart item not found")

    db.delete(item)
    db.commit()
    return {"message": "Item removed from cart"}


# ============================================================
# ORDER API ROUTES
# ============================================================

@app.post("/api/orders/checkout")
async def checkout(
    checkout_data: CheckoutRequest,
    request: Request,
    db: Session = Depends(get_db)
):
    """Checkout for logged-in users."""
    user = get_current_user(request, db)
    if not user:
        raise HTTPException(status_code=401, detail="Not logged in")

    cart_items = get_cart_items(db, user_id=user.id)
    if not cart_items:
        raise HTTPException(status_code=400, detail="Cart is empty")

    total = 0.0
    order_items = []

    for cart_item in cart_items:
        product = db.query(Product).filter(Product.id == cart_item.product_id).first()
        if not product or product.stock < cart_item.quantity:
            raise HTTPException(status_code=400, detail="Insufficient stock")

        item_total = product.price * cart_item.quantity
        total += item_total

        order_items.append(OrderItem(
            product_id=product.id,
            quantity=cart_item.quantity,
            price=product.price
        ))
        product.stock -= cart_item.quantity

    order = Order(
        user_id=user.id,
        total_amount=round(total, 2),
        status=OrderStatus.PENDING.value,
        shipping_name=checkout_data.shipping_name,
        shipping_address=checkout_data.shipping_address,
        shipping_city=checkout_data.shipping_city,
        shipping_phone=checkout_data.shipping_phone,
        notes=checkout_data.notes
    )
    db.add(order)
    db.flush()

    for item in order_items:
        item.order_id = order.id
        db.add(item)

    history = OrderStatusHistory(
        order_id=order.id,
        status=OrderStatus.PENDING.value,
        message="Order placed successfully"
    )
    db.add(history)

    for cart_item in cart_items:
        db.delete(cart_item)

    db.commit()
    db.refresh(order)

    return {"message": "Order placed successfully", "order_id": order.id}


@app.post("/api/orders/guest-checkout")
async def guest_checkout(
    checkout_data: GuestCheckoutRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db)
):
    """Checkout for guest users - no login required."""
    guest_id = get_guest_id(request, response)
    cart_items = get_cart_items(db, guest_id=guest_id)

    if not cart_items:
        raise HTTPException(status_code=400, detail="Cart is empty")

    total = 0.0
    order_items = []

    for cart_item in cart_items:
        product = db.query(Product).filter(Product.id == cart_item.product_id).first()
        if not product or product.stock < cart_item.quantity:
            raise HTTPException(status_code=400, detail="Insufficient stock")

        item_total = product.price * cart_item.quantity
        total += item_total

        order_items.append(OrderItem(
            product_id=product.id,
            quantity=cart_item.quantity,
            price=product.price
        ))
        product.stock -= cart_item.quantity

    order = Order(
        guest_id=guest_id,
        guest_email=checkout_data.guest_email,
        guest_phone=checkout_data.guest_phone,
        total_amount=round(total, 2),
        status=OrderStatus.PENDING.value,
        shipping_name=checkout_data.guest_name,
        shipping_address=checkout_data.shipping_address,
        shipping_city=checkout_data.shipping_city,
        shipping_phone=checkout_data.guest_phone,
        notes=checkout_data.notes
    )
    db.add(order)
    db.flush()

    for item in order_items:
        item.order_id = order.id
        db.add(item)

    history = OrderStatusHistory(
        order_id=order.id,
        status=OrderStatus.PENDING.value,
        message="Order placed successfully"
    )
    db.add(history)

    for cart_item in cart_items:
        db.delete(cart_item)

    db.commit()
    db.refresh(order)

    return {"message": "Order placed successfully", "order_id": order.id}


@app.get("/api/orders")
async def get_orders(request: Request, response: Response, db: Session = Depends(get_db)):
    """Get orders for logged-in user, or by guest_id cookie."""
    user = get_current_user(request, db)
    guest_id = get_guest_id(request, response)

    if user:
        orders = db.query(Order).filter(Order.user_id == user.id).order_by(Order.created_at.desc()).all()
    else:
        orders = db.query(Order).filter(Order.guest_id == guest_id).order_by(Order.created_at.desc()).all()

    return orders


@app.get("/api/orders/{order_id}")
async def get_order(order_id: int, request: Request, response: Response, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    guest_id = get_guest_id(request, response)

    query = db.query(Order).filter(Order.id == order_id)
    if user:
        query = query.filter(Order.user_id == user.id)
    else:
        query = query.filter(Order.guest_id == guest_id)

    order = query.first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


@app.get("/api/orders/{order_id}/tracking")
async def get_order_tracking(order_id: int, request: Request, response: Response, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    guest_id = get_guest_id(request, response)

    query = db.query(Order).filter(Order.id == order_id)
    if user:
        query = query.filter(Order.user_id == user.id)
    else:
        query = query.filter(Order.guest_id == guest_id)

    order = query.first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    history = db.query(OrderStatusHistory).filter(
        OrderStatusHistory.order_id == order_id
    ).order_by(OrderStatusHistory.created_at.asc()).all()

    history_list = [
        {
            "status": h.status,
            "message": h.message,
            "created_at": h.created_at.isoformat() if h.created_at else None
        }
        for h in history
    ]

    order_date = order.created_at or datetime.now()
    estimated = order_date + timedelta(days=5)

    return {
        "order": order,
        "history": history_list,
        "estimated_delivery": estimated.strftime("%B %d, %Y")
    }


# ============================================================
# ORDER TRACKING BY EMAIL/PHONE (no login needed)
# ============================================================

@app.post("/api/orders/track")
async def track_order_by_info(
    tracking: TrackingRequest,
    db: Session = Depends(get_db)
):
    """Track orders by email or phone - no login required."""
    if not tracking.email and not tracking.phone:
        raise HTTPException(status_code=400, detail="Please provide email or phone number")

    query = db.query(Order)
    if tracking.email and tracking.phone:
        query = query.filter(
            (Order.guest_email == tracking.email) | (Order.shipping_phone == tracking.phone)
        )
    elif tracking.email:
        query = query.filter(Order.guest_email == tracking.email)
    elif tracking.phone:
        query = query.filter(Order.shipping_phone == tracking.phone)

    orders = query.order_by(Order.created_at.desc()).all()

    if not orders:
        raise HTTPException(status_code=404, detail="No orders found with the provided information")

    return orders





# ============================================================
# ADMIN DASHBOARD API
# ============================================================

@app.get("/api/admin/dashboard")
async def admin_dashboard(db: Session = Depends(get_db)):
    """Main dashboard stats for the admin panel."""
    total_users = db.query(func.count(User.id)).scalar() or 0
    total_orders = db.query(func.count(Order.id)).scalar() or 0
    total_revenue = db.query(func.coalesce(func.sum(Order.total_amount), 0)).scalar()
    active_products = db.query(func.count(Product.id)).scalar() or 0
    low_stock_products = db.query(func.count(Product.id)).filter(Product.stock < 10).scalar() or 0

    # Orders by status
    status_counts = db.query(
        Order.status,
        func.count(Order.id)
    ).group_by(Order.status).all()
    orders_by_status = {status: count for status, count in status_counts}

    # Orders per user (top 10)
    orders_per_user = db.query(
        User.username,
        User.full_name,
        User.email,
        func.count(Order.id).label("order_count")
    ).join(Order, User.id == Order.user_id, isouter=True)\
     .group_by(User.id)\
     .order_by(func.count(Order.id).desc())\
     .limit(10).all()

    # Recent orders (last 10)
    recent_orders = db.query(Order).order_by(Order.created_at.desc()).limit(10).all()

    # Guest orders (not linked to a user)
    guest_order_count = db.query(func.count(Order.id)).filter(Order.user_id == None).scalar() or 0
    guest_orders = db.query(Order).filter(Order.user_id == None).order_by(Order.created_at.desc()).limit(10).all()

    # Average order value
    avg_order_value = db.query(func.avg(Order.total_amount)).scalar() or 0

    return {
        "total_users": total_users,
        "total_orders": total_orders,
        "total_revenue": round(float(total_revenue), 2),
        "active_products": active_products,
        "low_stock_products": low_stock_products,
        "guest_order_count": guest_order_count,
        "average_order_value": round(float(avg_order_value), 2),
        "orders_by_status": orders_by_status,
        "orders_per_user": [
            {
                "username": username,
                "full_name": full_name,
                "email": email,
                "order_count": order_count
            }
            for username, full_name, email, order_count in orders_per_user
        ],
        "recent_orders": [
            {
                "id": o.id,
                "user_id": o.user_id,
                "guest_email": o.guest_email,
                "total_amount": o.total_amount,
                "status": o.status,
                "created_at": o.created_at.isoformat() if o.created_at else None
            }
            for o in recent_orders
        ],
        "guest_orders": [
            {
                "id": o.id,
                "guest_email": o.guest_email,
                "guest_phone": o.guest_phone,
                "total_amount": o.total_amount,
                "status": o.status,
                "created_at": o.created_at.isoformat() if o.created_at else None
            }
            for o in guest_orders
        ],
        "all_users": [
            {
                "id": u.id,
                "username": u.username,
                "full_name": u.full_name,
                "email": u.email,
                "created_at": u.created_at.isoformat() if u.created_at else None
            }
            for u in db.query(User).order_by(User.created_at.desc()).all()
        ]
    }


@app.get("/api/admin/orders")
async def admin_get_orders(
    status: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Get all orders with optional status filter."""
    query = db.query(Order)
    if status:
        query = query.filter(Order.status == status)
    orders = query.order_by(Order.created_at.desc()).all()
    return [
        {
            "id": o.id,
            "user_id": o.user_id,
            "guest_email": o.guest_email,
            "guest_phone": o.guest_phone,
            "shipping_name": o.shipping_name,
            "shipping_address": o.shipping_address,
            "shipping_city": o.shipping_city,
            "total_amount": o.total_amount,
            "status": o.status,
            "created_at": o.created_at.isoformat() if o.created_at else None,
            "items": [
                {
                    "product_id": i.product_id,
                    "quantity": i.quantity,
                    "price": i.price
                }
                for i in o.items
            ]
        }
        for o in orders
    ]


@app.get("/api/admin/users")
async def admin_get_users(db: Session = Depends(get_db)):
    """Get all users with their order counts."""
    users = db.query(User).order_by(User.created_at.desc()).all()
    result = []
    for u in users:
        order_count = db.query(func.count(Order.id)).filter(Order.user_id == u.id).scalar() or 0
        total_spent = db.query(func.coalesce(func.sum(Order.total_amount), 0)).filter(Order.user_id == u.id).scalar() or 0
        result.append({
            "id": u.id,
            "username": u.username,
            "full_name": u.full_name,
            "email": u.email,
            "phone": u.phone,
            "city": u.city,
            "created_at": u.created_at.isoformat() if u.created_at else None,
            "order_count": order_count,
            "total_spent": round(float(total_spent), 2)
        })
    return result


@app.get("/api/admin/products")
async def admin_get_products(db: Session = Depends(get_db)):
    """Get all products with stock info."""
    products = db.query(Product).order_by(Product.created_at.desc()).all()
    result = []
    for p in products:
        sold = db.query(func.coalesce(func.sum(OrderItem.quantity), 0)).filter(OrderItem.product_id == p.id).scalar() or 0
        result.append({
            "id": p.id,
            "name": p.name,
            "price": p.price,
            "stock": p.stock,
            "category": p.category,
            "rating": p.rating,
            "total_sold": sold,
            "created_at": p.created_at.isoformat() if p.created_at else None
        })
    return result


@app.put("/api/admin/orders/{order_id}/status")
async def update_order_status(
    order_id: int,
    status_update: OrderStatusUpdate,
    db: Session = Depends(get_db)
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    order.status = status_update.status

    history = OrderStatusHistory(
        order_id=order_id,
        status=status_update.status,
        message=status_update.message or f"Status updated to {status_update.status}"
    )
    db.add(history)
    db.commit()

    return {"message": "Order status updated"}


# ============================================================
# AI SHOPPING AGENT
# ============================================================

import json
from typing import Dict, Any

# In-memory conversation store (keyed by session id)
_agent_sessions: Dict[str, Dict[str, Any]] = {}


# --- helpers ---

def _get_session(session_id: str) -> Dict[str, Any]:
    if session_id not in _agent_sessions:
        _agent_sessions[session_id] = {
            "step": "idle",          # idle | browsing | selecting | confirming_add | checkout
            "products": [],           # last search results
            "selected_product": None, # currently selected product id
            "quantity": 1,
        }
    return _agent_sessions[session_id]


def _keyword_search(query: str, db: Session) -> list:
    """Multi-word fuzzy keyword search across name, description, category."""
    words = [w.strip() for w in query.lower().split() if w.strip()]
    if not words:
        return []

    # Build an OR filter across words for broader matching
    from sqlalchemy import or_
    conditions = []
    for w in words:
        conditions.append(Product.name.ilike(f"%{w}%"))
        conditions.append(Product.description.ilike(f"%{w}%"))
        conditions.append(Product.category.ilike(f"%{w}%"))

    products = db.query(Product).filter(or_(*conditions)).order_by(Product.rating.desc()).limit(10).all()
    return [
        {
            "id": p.id, "name": p.name, "price": p.price,
            "image_url": p.image_url, "category": p.category,
            "rating": p.rating, "stock": p.stock,
            "description": (p.description or "")[:120],
        }
        for p in products
    ]


# Intent detection (simple keyword-based — no external AI needed)
_NAVIGATION_INTENTS = {
    "go to cart":    "cart",
    "view cart":     "cart",
    "show cart":     "cart",
    "open cart":     "cart",
    "go to checkout": "checkout",
    "checkout":      "checkout",
    "proceed to checkout": "checkout",
    "proceed to payment": "checkout",
    "go to products": "products",
    "show products":  "products",
    "browse":         "products",
    "go home":        "home",
    "go to home":     "home",
    "go to homepage": "home",
}

_ADD_CART_PATTERNS = ["add to cart", "add this", "add it", "buy this", "buy it", "i want this", "i want it", "add to my cart"]
_QUANTITY_PATTERNS = ["quantity", "how many", "units", "pcs", "pieces"]
_HELP_PATTERNS = ["help", "what can you do", "features", "how to use"]
_GREETING_PATTERNS = ["hello", "hi", "hey", "good morning", "good afternoon", "good evening", "howdy"]

def _detect_intent(text: str, session: dict = None):
    """Return (intent, payload) tuple.

    When the user is in the 'selecting' step (already chose a product and
    is being asked for quantity), a bare number is treated as quantity
    rather than another product selection.
    """
    lower = text.lower().strip()

    # Greeting
    for g in _GREETING_PATTERNS:
        if lower.startswith(g) or lower == g:
            return ("greeting", None)

    # Help
    for h in _HELP_PATTERNS:
        if h in lower:
            return ("help", None)

    # Navigation
    for pattern, target in _NAVIGATION_INTENTS.items():
        if pattern in lower:
            return ("navigate", target)

    # Quantity (explicit keyword like "quantity 3")
    for p in _QUANTITY_PATTERNS:
        if p in lower:
            import re
            nums = re.findall(r'\d+', lower)
            qty = int(nums[0]) if nums else None
            return ("quantity", qty)

    # Add to cart
    for p in _ADD_CART_PATTERNS:
        if p in lower:
            return ("add_cart", None)

    # Numeric input — context-aware
    if lower.isdigit():
        num = int(lower)
        if session and session.get("step") == "selecting" and session.get("selected_product") is not None:
            # User already selected a product and is being asked for quantity
            return ("quantity", num)
        else:
            # Treat as product selection from a search result list
            return ("select", num)

    # Default: treat as product search
    return ("search", text)


@app.post("/api/agent/chat")
async def agent_chat(request: Request, db: Session = Depends(get_db)):
    """AI shopping agent chat endpoint.

    Expects JSON: { "message": "...", "session_id": "..." }
    Returns: { "reply": "...", "products": [...], "actions": [...] }
    """
    body = await request.json()
    user_message = body.get("message", "").strip()
    session_id = body.get("session_id", "default")

    if not user_message:
        return {"reply": "Please type a message so I can help you!", "products": [], "actions": []}

    session = _get_session(session_id)
    intent, payload = _detect_intent(user_message, session)

    reply = ""
    products = []
    actions = []  # list of {type, label, url/value}

    # ---- INTENT ROUTING ----

    if intent == "greeting":
        reply = (
            "Hey there! 👋 I'm your Shopping Assistant. "
            "You can ask me to find products, add them to your cart, "
            "or navigate to any page. What are you looking for today?"
        )

    elif intent == "help":
        reply = (
            "Here's what I can do:\n"
            "• 🔍 **Search products** — tell me what you're looking for\n"
            "• 🛒 **Add to cart** — pick a product and I'll add it\n"
            "• 🚀 **Navigate** — say \"go to cart\", \"go to checkout\", \"go to products\"\n"
            "• 💰 **Checkout** — say \"proceed to checkout\" when you're ready\n"
            "\nJust type naturally and I'll help you out!"
        )

    elif intent == "navigate":
        route_map = {"cart": "/cart", "checkout": "/checkout", "products": "/products", "home": "/"}
        url = route_map.get(payload, "/")
        label_map = {"cart": "Go to Cart", "checkout": "Go to Checkout", "products": "Browse Products", "home": "Go Home"}
        reply = f"Taking you to {payload.replace('_', ' ')}! 🚀"
        actions.append({"type": "navigate", "label": label_map.get(payload, "Go"), "url": url})

    elif intent == "select":
        idx = payload - 1  # 1-indexed
        if session["products"] and 0 <= idx < len(session["products"]):
            p = session["products"][idx]
            session["selected_product"] = p["id"]
            session["step"] = "selecting"
            session["quantity"] = 1
            reply = (
                f"Great choice! You selected **{p['name']}** (${p['price']:.2f}).\n\n"
                f"How many would you like? (default: 1)\n"
                f"Or just say \"add to cart\" to add 1."
            )
        else:
            reply = "Hmm, I don't see that product number in the list. Could you try again?"

    elif intent == "quantity":
        if payload is not None:
            session["quantity"] = max(1, payload)
            reply = (
                f"Got it — quantity set to **{session['quantity']}**.\n"
                f"Say \"add to cart\" when you're ready, or pick another product!"
            )
            session["step"] = "selecting"
        else:
            reply = "How many would you like? Just give me a number."

    elif intent == "add_cart":
        if session["selected_product"] is None:
            reply = "You haven't selected a product yet. Search for something first!"
        else:
            pid = session["selected_product"]
            qty = session["quantity"]
            product = db.query(Product).filter(Product.id == pid).first()
            if product and product.stock >= qty:
                # Add to cart using existing logic
                user_id = None
                guest_id = request.cookies.get("guest_id")
                user_id_cookie = request.cookies.get("user_id")
                if user_id_cookie:
                    try:
                        user_id = int(user_id_cookie)
                    except (ValueError, TypeError):
                        pass

                query = db.query(CartItem).filter(CartItem.product_id == pid)
                if user_id:
                    query = query.filter(CartItem.user_id == user_id)
                elif guest_id:
                    query = query.filter(CartItem.guest_id == guest_id)

                existing = query.first()
                if existing:
                    existing.quantity += qty
                else:
                    new_item = CartItem(
                        user_id=user_id if user_id else None,
                        guest_id=None if user_id else guest_id,
                        product_id=pid,
                        quantity=qty,
                    )
                    db.add(new_item)
                db.commit()

                reply = (
                    f"✅ **{qty}× {product.name}** added to your cart!\n\n"
                    f"Would you like to:"
                )
                actions.append({"type": "navigate", "label": "🛒 View Cart", "url": "/cart"})
                actions.append({"type": "navigate", "label": "💳 Checkout", "url": "/checkout"})
                actions.append({"type": "search", "label": "🔍 Continue Shopping"})

                session["selected_product"] = None
                session["step"] = "idle"
            else:
                reply = "Sorry, that product is out of stock or doesn't have enough quantity."

    elif intent == "search":
        results = _keyword_search(payload, db)
        session["products"] = results
        session["step"] = "browsing"

        if not results:
            reply = f"I couldn't find any products matching **\"{payload}\"**. Try a different keyword!"
        else:
            reply = f"I found **{len(results)}** product(s) for **\"{payload}\"**:\n\nTap a number (1–{len(results)}) to select, or ask me for details!"
            products = results

    else:
        reply = "I'm not sure what you mean. Try searching for a product or say \"help\" to see what I can do!"

    return {"reply": reply, "products": products, "actions": actions}


# ============================================================
# SEED DATA
# ============================================================

@app.on_event("startup")
async def seed_database():
    db = SessionLocal()
    try:
        if db.query(Product).count() > 0:
            return

        sample_products = [
            Product(
                name="Wireless Noise-Cancelling Headphones",
                description="Premium over-ear headphones with active noise cancellation. 30-hour battery life, crystal-clear audio, and ultra-comfortable memory foam cushions.",
                price=299.99,
                image_url="https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500",
                category="Electronics",
                stock=50,
                rating=4.8
            ),
            Product(
                name="Smart Fitness Watch",
                description="Track your health and fitness goals with this advanced smartwatch. Heart rate monitoring, GPS tracking, sleep analysis, and 7-day battery life.",
                price=199.99,
                image_url="https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=500",
                category="Electronics",
                stock=75,
                rating=4.6
            ),
            Product(
                name="Premium Leather Backpack",
                description="Handcrafted genuine leather backpack with padded laptop compartment. Classic design meets modern functionality.",
                price=149.99,
                image_url="https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=500",
                category="Fashion",
                stock=30,
                rating=4.7
            ),
            Product(
                name="Organic Green Tea Collection",
                description="Curated selection of 6 premium organic green teas from Japan and China. 100+ tea bags.",
                price=39.99,
                image_url="https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=500",
                category="Food & Beverages",
                stock=100,
                rating=4.5
            ),
            Product(
                name="Minimalist Desk Lamp",
                description="Modern LED desk lamp with adjustable brightness and color temperature. Touch controls, USB charging port.",
                price=79.99,
                image_url="https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=500",
                category="Home & Living",
                stock=40,
                rating=4.4
            ),
            Product(
                name="Professional Camera Lens",
                description="50mm f/1.8 prime lens. Perfect portrait lens with beautiful bokeh. Compatible with all major mounts.",
                price=449.99,
                image_url="https://images.unsplash.com/photo-1617005082133-548c4dd27f35?w=500",
                category="Electronics",
                stock=20,
                rating=4.9
            ),
            Product(
                name="Ergonomic Office Chair",
                description="Fully adjustable ergonomic chair with lumbar support, adjustable armrests, and breathable mesh back.",
                price=349.99,
                image_url="https://images.unsplash.com/photo-1592078615290-033ee584e267?w=500",
                category="Home & Living",
                stock=25,
                rating=4.7
            ),
            Product(
                name="Wireless Mechanical Keyboard",
                description="Compact 75% layout mechanical keyboard with hot-swappable switches. RGB backlighting, Bluetooth 5.0.",
                price=129.99,
                image_url="https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?w=500",
                category="Electronics",
                stock=60,
                rating=4.6
            ),
            Product(
                name="Handmade Ceramic Mug Set",
                description="Set of 4 artisan ceramic mugs, each with unique glaze patterns. Microwave and dishwasher safe.",
                price=59.99,
                image_url="https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?w=500",
                category="Home & Living",
                stock=45,
                rating=4.3
            ),
            Product(
                name="Running Shoes Pro",
                description="Lightweight performance running shoes with responsive cushioning and breathable mesh upper.",
                price=179.99,
                image_url="https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=500",
                category="Fashion",
                stock=80,
                rating=4.8
            ),
            Product(
                name="Portable Bluetooth Speaker",
                description="Waterproof portable speaker with 360 sound. 24-hour playtime, built-in microphone.",
                price=89.99,
                image_url="https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=500",
                category="Electronics",
                stock=55,
                rating=4.5
            ),
            Product(
                name="Yoga Mat Premium",
                description="Non-slip eco-friendly yoga mat with alignment lines. 6mm thick for extra cushioning.",
                price=49.99,
                image_url="https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=500",
                category="Sports",
                stock=90,
                rating=4.4
            ),
        ]

        db.add_all(sample_products)
        db.commit()
        print("Database seeded with sample products!")

    finally:
        db.close()
