"""
DATABASE MODELS
===============
This file defines the database structure (tables) for our ecommerce app.
Each class represents a table in the database.

WHY: Models are the foundation - they define what data we store and how
different pieces of data relate to each other (e.g., a user has many orders).
"""

from sqlalchemy import Column, Integer, String, Float, Text, DateTime, ForeignKey, Enum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base
import enum


# Why enum? It restricts values to a fixed set - prevents invalid order statuses
class OrderStatus(str, enum.Enum):
    PENDING = "pending"          # Order just placed
    CONFIRMED = "confirmed"      # Store confirmed the order
    SHIPPED = "shipped"          # Package sent out
    OUT_FOR_DELIVERY = "out_for_delivery"  # On the way to you
    DELIVERED = "delivered"      # Successfully delivered
    CANCELLED = "cancelled"      # Order was cancelled


class User(Base):
    """
    USER TABLE
    ----------
    Stores customer information.
    WHY: We need to track who placed which order and what's in their cart.
    """
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    email = Column(String(100), unique=True, nullable=False)
    full_name = Column(String(100))
    # WHY store hashed password, never plain text? Security!
    hashed_password = Column(String(255), nullable=False)
    phone = Column(String(20))
    address = Column(Text)
    city = Column(String(100))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships - WHY? Allows us to easily get all orders for a user
    orders = relationship("Order", back_populates="user")
    cart_items = relationship("CartItem", back_populates="user")


class Product(Base):
    """
    PRODUCT TABLE
    -------------
    Stores all products available in the store.
    WHY: Central catalog that both the product listing and detail pages pull from.
    """
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False, index=True)
    description = Column(Text)
    price = Column(Float, nullable=False)
    # WHY image_url? We store a URL rather than the actual image to keep DB light
    image_url = Column(String(500))
    category = Column(String(100), index=True)
    stock = Column(Integer, default=0)  # Inventory tracking
    rating = Column(Float, default=0.0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class CartItem(Base):
    """
    CART ITEM TABLE
    ---------------
    Tracks what products a user (or guest) has in their shopping cart.
    WHY: Carts are per-user/per-guest and per-product, so we need a junction table.
    Supports both logged-in users (user_id) and guest sessions (guest_id).
    """
    __tablename__ = "cart_items"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    guest_id = Column(String(100), nullable=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    quantity = Column(Integer, default=1)
    added_at = Column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (
        {"extend_existing": True},
    )

    user = relationship("User", back_populates="cart_items")
    product = relationship("Product")


class Order(Base):
    """
    ORDER TABLE
    -----------
    Stores completed orders after checkout.
    Supports both registered users and guest checkouts.
    WHY: Separates cart (temporary) from orders (permanent records).
    """
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    guest_id = Column(String(100), nullable=True, index=True)
    guest_email = Column(String(100), nullable=True)
    guest_phone = Column(String(20), nullable=True)
    total_amount = Column(Float, nullable=False)
    status = Column(String(20), default=OrderStatus.PENDING.value)
    # Delivery info snapshot
    shipping_name = Column(String(100))
    shipping_address = Column(Text)
    shipping_city = Column(String(100))
    shipping_phone = Column(String(20))
    notes = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    user = relationship("User", back_populates="orders")
    items = relationship("OrderItem", back_populates="order")


class OrderItem(Base):
    """
    ORDER ITEM TABLE
    ----------------
    Individual items within an order.
    WHY: An order can contain multiple products, so we need a separate
    table to list each product, its quantity, and the price at time of purchase.
    """
    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    quantity = Column(Integer, nullable=False)
    price = Column(Float, nullable=False)

    order = relationship("Order", back_populates="items")
    product = relationship("Product")


class OrderStatusHistory(Base):
    """
    ORDER STATUS HISTORY
    --------------------
    Tracks every status change for an order.
    WHY: For the tracking page, we want to show the customer a timeline
    of where their order is and where it's been.
    """
    __tablename__ = "order_status_history"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    status = Column(String(20), nullable=False)
    message = Column(String(500))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    order = relationship("Order")
