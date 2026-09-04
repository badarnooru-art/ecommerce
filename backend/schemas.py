"""
PYDANTIC SCHEMAS
================
These define the shape of data going in and out of our API.
WHY separate schemas from models?
1. Security: We never expose internal fields (like hashed passwords)
2. Validation: Pydantic automatically validates incoming data
3. Documentation: FastAPI uses these to generate API docs
"""

from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime


# ============================================================
# USER SCHEMAS
# ============================================================

class UserCreate(BaseModel):
    """Schema for user registration."""
    username: str
    email: str
    full_name: Optional[str] = None
    password: str
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None


class UserLogin(BaseModel):
    """Schema for login."""
    username: str
    password: str


class UserResponse(BaseModel):
    """Schema for sending user data back to the client."""
    id: int
    username: str
    email: str
    full_name: Optional[str]
    phone: Optional[str]
    address: Optional[str]
    city: Optional[str]

    class Config:
        from_attributes = True


# ============================================================
# PRODUCT SCHEMAS
# ============================================================

class ProductBase(BaseModel):
    """Common product fields."""
    name: str
    description: Optional[str] = None
    price: float
    image_url: Optional[str] = None
    category: Optional[str] = None
    stock: int = 0
    rating: float = 0.0


class ProductCreate(ProductBase):
    """Schema for creating a new product (admin use)."""
    pass


class ProductResponse(ProductBase):
    """Schema for sending product data to the client."""
    id: int
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ============================================================
# CART SCHEMAS
# ============================================================

class CartItemAdd(BaseModel):
    """Schema for adding item to cart."""
    product_id: int
    quantity: int = 1


class CartItemUpdate(BaseModel):
    """Schema for updating cart item quantity."""
    quantity: int


class CartItemResponse(BaseModel):
    """Schema for returning cart items with product details."""
    id: int
    product_id: int
    quantity: int
    product: ProductResponse

    class Config:
        from_attributes = True


class CartResponse(BaseModel):
    """Schema for the entire cart."""
    items: List[CartItemResponse]
    total: float
    item_count: int


# ============================================================
# ORDER SCHEMAS
# ============================================================

class CheckoutRequest(BaseModel):
    """Schema for logged-in user checkout."""
    shipping_name: str
    shipping_address: str
    shipping_city: str
    shipping_phone: str
    notes: Optional[str] = None


class GuestCheckoutRequest(BaseModel):
    """Schema for guest checkout - collects email and phone for tracking."""
    guest_name: str
    guest_email: str
    guest_phone: str
    shipping_address: str
    shipping_city: str
    notes: Optional[str] = None


class OrderItemResponse(BaseModel):
    """Schema for order items."""
    id: int
    product_id: int
    quantity: int
    price: float
    product: ProductResponse

    class Config:
        from_attributes = True


class OrderResponse(BaseModel):
    """Schema for sending order details to the client."""
    id: int
    total_amount: float
    status: str
    guest_email: Optional[str] = None
    guest_phone: Optional[str] = None
    shipping_name: Optional[str]
    shipping_address: Optional[str]
    shipping_city: Optional[str]
    shipping_phone: Optional[str]
    notes: Optional[str]
    created_at: Optional[datetime]
    updated_at: Optional[datetime]
    items: List[OrderItemResponse] = []

    class Config:
        from_attributes = True


class OrderStatusUpdate(BaseModel):
    """Schema for admin to update order status."""
    status: str
    message: Optional[str] = None


class TrackingRequest(BaseModel):
    """Schema for guest order tracking - lookup by email or phone."""
    email: Optional[str] = None
    phone: Optional[str] = None


class TrackingResponse(BaseModel):
    """Schema for order tracking."""
    order: OrderResponse
    history: List[dict] = []
    estimated_delivery: Optional[str] = None
