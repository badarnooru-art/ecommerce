# 🛍️ ShopEase - Ecommerce Application

A modern, full-stack ecommerce application built with **FastAPI** (backend) and **CSS/HTML/JavaScript** (frontend).

## 📋 Table of Contents

- [Architecture Overview](#architecture-overview)
- [Project Structure](#project-structure)
- [Why These Technologies?](#why-these-technologies)
- [Setup & Installation](#setup--installation)
- [Features](#features)
- [API Documentation](#api-documentation)

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                      CLIENT (Browser)                       │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │  HTML Pages  │  │  CSS Styles │  │  JavaScript Logic   │ │
│  │  (Structure) │  │  (Design)   │  │  (Interactivity)    │ │
│  └─────────────┘  └─────────────┘  └─────────────────────┘ │
└───────────────────────────┬─────────────────────────────────┘
                            │ HTTP Requests (JSON)
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    SERVER (FastAPI)                          │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │  API Routes  │  │   Schemas   │  │    Middleware        │ │
│  │  (Endpoints) │  │  (Validate) │  │   (Auth, CORS)      │ │
│  └─────────────┘  └─────────────┘  └─────────────────────┘ │
└───────────────────────────┬─────────────────────────────────┘
                            │ SQL Queries
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    DATABASE (SQLite)                         │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │   Products   │  │    Users    │  │  Orders & Cart      │ │
│  └─────────────┘  └─────────────┘  └─────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### Why This Architecture?

1. **Separation of Concerns**: Frontend handles display, backend handles logic, database handles storage
2. **Single Server**: Both frontend and API served from FastAPI - simplifies deployment
3. **RESTful API**: Clean, predictable endpoints following REST conventions
4. **Server-Side Rendering**: HTML pages served by the same backend - no CORS issues

---

## 📁 Project Structure

```
shopease/
│
├── backend/
│   ├── main.py          # FastAPI app, routes, and startup logic
│   ├── models.py        # Database models (what data we store)
│   ├── schemas.py       # Pydantic schemas (data validation)
│   └── database.py      # Database connection setup
│
├── frontend/
│   ├── index.html       # Homepage with hero and featured products
│   ├── products.html    # Product listing with search and filters
│   ├── product-detail.html  # Single product view with add to cart
│   ├── cart.html        # Shopping cart with quantity management
│   ├── checkout.html    # Checkout form with order summary
│   ├── orders.html      # List of all user orders
│   ├── order-detail.html    # Order tracking with timeline
│   ├── login.html       # User login form
│   ├── register.html    # User registration form
│   └── static/
│       ├── styles.css   # All CSS styles (responsive, modern design)
│       └── app.js       # All JavaScript (API calls, UI updates)
│
├── requirements.txt     # Python dependencies
└── README.md           # This file
```

---

## 🛠️ Why These Technologies?

### Backend: FastAPI

| Reason | Explanation |
|--------|-------------|
| **Speed** | One of the fastest Python frameworks - async support handles many requests |
| **Type Safety** | Python type hints are used for automatic validation and documentation |
| **Auto Docs** | Generates interactive API docs at `/docs` - great for testing |
| **Simplicity** | Clean, readable code that's easy to understand and maintain |

### Frontend: Vanilla CSS + JavaScript

| Reason | Explanation |
|--------|-------------|
| **No Build Step** | Works immediately - no npm, webpack, or compilation needed |
| **Performance** | Minimal overhead - loads fast, runs fast |
| **Learning** | Easy to understand how everything works |
| **Simplicity** | One CSS file, one JS file - easy to maintain |

### Database: SQLite

| Reason | Explanation |
|--------|-------------|
| **Zero Setup** | No server to install - creates a file automatically |
| **Portability** | Single file database - easy to backup and move |
| **SQLAlchemy ORM** | Write Python instead of SQL - less error-prone |
| **Easy Migration** | Can upgrade to PostgreSQL in production by changing one line |

---

## 🚀 Setup & Installation

### Prerequisites
- Python 3.8 or higher
- pip (Python package manager)

### Steps

1. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

2. **Run the application**
   ```bash
   cd backend
   python -m uvicorn main:app --reload
   ```

3. **Open in browser**
   ```
   http://localhost:8000
   ```

4. **View API docs** (optional)
   ```
   http://localhost:8000/docs
   ```

The database will be created automatically with sample products on first run.

---

## ✨ Features

### 👤 User Features
- **Registration & Login** - Create account, login with session cookies
- **Product Browsing** - Grid layout with search and category filters
- **Product Details** - Full product info with images, ratings, and stock
- **Shopping Cart** - Add/remove items, adjust quantities
- **Checkout** - Enter shipping info, place order
- **Order Tracking** - Visual timeline with status history

### 🎨 UI/UX Features
- **Responsive Design** - Works on desktop, tablet, and mobile
- **Loading Skeletons** - Shows layout while content loads
- **Toast Notifications** - Non-intrusive feedback messages
- **Smooth Animations** - Hover effects and transitions
- **Visual Feedback** - Buttons lift on hover, status badges color-coded

### 🏛️ Architecture Features
- **RESTful API** - Clean, predictable endpoints
- **Data Validation** - Pydantic schemas validate all inputs
- **Session-based Auth** - Secure cookie-based authentication
- **Seed Data** - Sample products for immediate testing
- **Error Handling** - Graceful error messages throughout

---

## 📚 API Documentation

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create new account |
| POST | `/api/auth/login` | Login with credentials |
| POST | `/api/auth/logout` | Clear session |
| GET | `/api/auth/me` | Get current user |

### Products
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/products` | List all products |
| GET | `/api/products/{id}` | Get product details |
| GET | `/api/categories` | List all categories |

### Cart
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/cart` | Get user's cart |
| POST | `/api/cart` | Add item to cart |
| PUT | `/api/cart/{id}` | Update item quantity |
| DELETE | `/api/cart/{id}` | Remove item from cart |

### Orders
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/orders/checkout` | Place order |
| GET | `/api/orders` | List user's orders |
| GET | `/api/orders/{id}` | Get order details |
| GET | `/api/orders/{id}/tracking` | Get order tracking |

---

## 🎨 Design Decisions

### Color Palette
- **Primary Blue (#2563eb)**: Trust and reliability - common in ecommerce
- **Dark Gray Text (#1f2937)**: Softer than pure black, easier on eyes
- **Green for Success (#10b981)**: Universal positive indicator
- **Red for Errors (#ef4444)**: Clear warning signals

### Typography
- **Inter Font**: Modern, highly readable, works at all sizes
- **8px Grid System**: Consistent spacing throughout the design
- **Font Weights**: 400 (body), 600 (emphasis), 700-800 (headings)

### Layout Patterns
- **Cards**: Group related information visually
- **Grid**: Responsive product layouts
- **Sticky Elements**: Cart summary stays visible while scrolling
- **Progressive Disclosure**: Show relevant info at each step

---

## 🔮 Production Improvements

This is a demonstration project. For production, consider:

1. **Authentication**: Use JWT tokens or OAuth2 instead of simple cookies
2. **Database**: Switch to PostgreSQL for better concurrency
3. **Payment Gateway**: Integrate Stripe or PayPal for real payments
4. **File Storage**: Use S3 for product images
5. **Caching**: Add Redis for frequently accessed data
6. **Search**: Implement Elasticsearch for advanced product search
7. **Monitoring**: Add logging and error tracking
8. **Testing**: Write unit and integration tests
9. **CI/CD**: Automated testing and deployment pipeline

---

## 📄 License

This project is open source and available for learning purposes.

---

**Built with ❤️ using FastAPI, CSS, and JavaScript**
