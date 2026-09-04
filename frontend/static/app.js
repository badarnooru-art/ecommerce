/**
 * ============================================================
 * SHOPEASE — APPLICATION JAVASCRIPT
 * ============================================================
 * Supports both logged-in users and guest checkout.
 * Guest users can browse, add to cart, checkout with just email/phone,
 * and track orders without creating an account.
 */

const API_BASE = '';

// ============================================================
// UTILITY FUNCTIONS
// ============================================================

async function apiCall(endpoint, options = {}) {
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            },
            ...options
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || 'Something went wrong');
        return data;
    } catch (error) {
        console.error('API Error:', error);
        throw error;
    }
}

function showToast(message, type = 'success') {
    let container = document.querySelector('.toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(100%)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function formatPrice(price) {
    return `$${parseFloat(price).toFixed(2)}`;
}

function getStarRating(rating) {
    const full = Math.floor(rating);
    const half = rating % 1 >= 0.5;
    let s = '';
    for (let i = 0; i < full; i++) s += '\u2605';
    if (half) s += '\u2605';
    for (let i = 0; i < 5 - Math.ceil(rating); i++) s += '\u2606';
    return s;
}

function getStatusLabel(status) {
    const labels = {
        'pending': 'Pending',
        'confirmed': 'Confirmed',
        'shipped': 'Shipped',
        'out_for_delivery': 'Out for Delivery',
        'delivered': 'Delivered',
        'cancelled': 'Cancelled'
    };
    return labels[status] || status;
}

// ============================================================
// NAVIGATION & AUTH
// ============================================================

let currentUser = null;

async function checkAuth() {
    try {
        const user = await apiCall('/api/auth/me');
        currentUser = user;
        updateUserUI(user);
        return user;
    } catch {
        currentUser = null;
        updateUserUI(null);
        return null;
    }
}

function updateUserUI(user) {
    const authNav = document.getElementById('auth-nav');
    if (!authNav) return;
    if (user) {
        authNav.innerHTML = `
            <li><a href="/orders">Orders</a></li>
            <li><a href="#" onclick="event.preventDefault(); logout()">${user.username}</a></li>
        `;
    } else {
        authNav.innerHTML = `
            <li><a href="/login">Sign In</a></li>
            <li><a href="/register" class="btn btn-primary btn-sm">Sign Up</a></li>
        `;
    }
}

async function updateCartBadge() {
    try {
        const cart = await apiCall('/api/cart');
        const badge = document.getElementById('cart-badge');
        if (badge) {
            badge.textContent = cart.item_count;
            badge.style.display = cart.item_count > 0 ? 'flex' : 'none';
        }
    } catch {
        // Not logged in and no guest session — that's okay
    }
}

async function logout() {
    await apiCall('/api/auth/logout', { method: 'POST' });
    window.location.href = '/';
}

// ============================================================
// PRODUCTS
// ============================================================

let allProducts = [];
let currentCategory = 'all';
let searchQuery = '';

async function loadProducts() {
    const grid = document.getElementById('products-grid');
    if (!grid) return;

    grid.innerHTML = Array(8).fill(`
        <div class="product-card">
            <div class="product-image skeleton skeleton-image"></div>
            <div class="product-info">
                <div class="skeleton skeleton-title"></div>
                <div class="skeleton skeleton-text"></div>
            </div>
        </div>
    `).join('');

    try {
        allProducts = await apiCall('/api/products');
        renderProducts();
    } catch {
        grid.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1">
                <div class="empty-icon">&#9888;</div>
                <h2>Failed to load products</h2>
                <p>Please try refreshing the page.</p>
            </div>
        `;
    }
}

function renderProducts() {
    const grid = document.getElementById('products-grid');
    if (!grid) return;

    let filtered = allProducts;
    if (currentCategory !== 'all') {
        filtered = filtered.filter(p => p.category === currentCategory);
    }
    if (searchQuery) {
        const q = searchQuery.toLowerCase();
        filtered = filtered.filter(p =>
            p.name.toLowerCase().includes(q) ||
            (p.description && p.description.toLowerCase().includes(q))
        );
    }

    if (filtered.length === 0) {
        grid.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1">
                <div class="empty-icon">&#128269;</div>
                <h2>No products found</h2>
                <p>Try adjusting your search or filter.</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = filtered.map(product => `
        <div class="product-card animate-fade-in-up" onclick="window.location.href='/product/${product.id}'">
            <div class="product-image">
                <img src="${product.image_url || 'https://via.placeholder.com/400x300?text=No+Image'}"
                     alt="${product.name}" loading="lazy">
                ${product.category ? `<span class="product-category">${product.category}</span>` : ''}
            </div>
            <div class="product-info">
                <h3 class="product-name">${product.name}</h3>
                <div class="product-rating">
                    <span class="stars">${getStarRating(product.rating)}</span>
                    <span>${product.rating}</span>
                </div>
                <div class="product-price">
                    <span class="price">${formatPrice(product.price)}</span>
                    <button class="add-cart-btn" onclick="event.stopPropagation(); quickAddToCart(${product.id})" title="Add to cart">+</button>
                </div>
            </div>
        </div>
    `).join('');
}

function handleSearch(query) {
    searchQuery = query;
    renderProducts();
}

function filterCategory(category, btn) {
    currentCategory = category;
    document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderProducts();
}

async function quickAddToCart(productId) {
    try {
        await apiCall('/api/cart', {
            method: 'POST',
            body: JSON.stringify({ product_id: productId, quantity: 1 })
        });
        showToast('Added to cart');
        updateCartBadge();
    } catch (error) {
        showToast(error.message, 'error');
    }
}

// ============================================================
// PRODUCT DETAIL
// ============================================================

let currentProduct = null;
let selectedQuantity = 1;

async function loadProductDetail() {
    const container = document.getElementById('product-detail');
    if (!container) return;

    const pathParts = window.location.pathname.split('/');
    const productId = pathParts[pathParts.length - 1];

    try {
        currentProduct = await apiCall(`/api/products/${productId}`);
        renderProductDetail();
    } catch {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">&#128533;</div>
                <h2>Product not found</h2>
                <p>This product may have been removed.</p>
                <a href="/products" class="btn btn-primary">Browse Products</a>
            </div>
        `;
    }
}

function renderProductDetail() {
    const container = document.getElementById('product-detail');
    if (!container || !currentProduct) return;

    const inStock = currentProduct.stock > 0;

    container.innerHTML = `
        <div class="product-detail animate-fade-in">
            <div class="product-detail-image">
                <img src="${currentProduct.image_url || 'https://via.placeholder.com/600x600?text=No+Image'}"
                     alt="${currentProduct.name}">
            </div>
            <div class="product-detail-info">
                ${currentProduct.category ? `<span class="category-badge">${currentProduct.category}</span>` : ''}
                <h1>${currentProduct.name}</h1>
                <div class="rating">
                    <span class="stars">${getStarRating(currentProduct.rating)}</span>
                    <span>${currentProduct.rating}</span>
                </div>
                <div class="price-section">
                    <span class="current-price">${formatPrice(currentProduct.price)}</span>
                </div>
                <p class="description">${currentProduct.description || 'No description available.'}</p>
                <div class="stock-status ${inStock ? 'in-stock' : 'out-of-stock'}">
                    ${inStock ? `In Stock (${currentProduct.stock} available)` : 'Out of Stock'}
                </div>
                ${inStock ? `
                    <div>
                        <label style="font-weight:600; margin-bottom:8px; display:block; font-size:0.85rem; color:var(--text-secondary)">Quantity</label>
                        <div class="quantity-selector">
                            <button onclick="changeQuantity(-1)">&minus;</button>
                            <span class="quantity-value" id="quantity">${selectedQuantity}</span>
                            <button onclick="changeQuantity(1)">+</button>
                        </div>
                    </div>
                    <div class="action-buttons">
                        <button class="btn btn-primary btn-lg" onclick="addToCartDetail()">Add to Cart</button>
                        <button class="btn btn-accent btn-lg" onclick="buyNow()">Buy Now</button>
                    </div>
                ` : `
                    <button class="btn btn-secondary btn-lg" disabled>Out of Stock</button>
                `}
            </div>
        </div>
    `;
}

function changeQuantity(delta) {
    selectedQuantity = Math.max(1, Math.min(currentProduct.stock, selectedQuantity + delta));
    document.getElementById('quantity').textContent = selectedQuantity;
}

async function addToCartDetail() {
    try {
        await apiCall('/api/cart', {
            method: 'POST',
            body: JSON.stringify({ product_id: currentProduct.id, quantity: selectedQuantity })
        });
        showToast(`${selectedQuantity} item(s) added to cart`);
        updateCartBadge();
    } catch (error) {
        showToast(error.message, 'error');
    }
}

async function buyNow() {
    await addToCartDetail();
    window.location.href = '/cart';
}

// ============================================================
// CART
// ============================================================

async function loadCart() {
    const container = document.getElementById('cart-content');
    if (!container) return;

    try {
        const cart = await apiCall('/api/cart');
        renderCart(cart);
    } catch (error) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">&#128722;</div>
                <h2>Your cart is empty</h2>
                <p>Start browsing to find something you love.</p>
                <a href="/products" class="btn btn-primary">Browse Products</a>
            </div>
        `;
    }
}

function renderCart(cart) {
    const container = document.getElementById('cart-content');
    if (!container) return;

    if (!cart.items || cart.items.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">&#128722;</div>
                <h2>Your cart is empty</h2>
                <p>Start browsing to find something you love.</p>
                <a href="/products" class="btn btn-primary">Browse Products</a>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="cart-layout">
            <div class="cart-items">
                ${cart.items.map(item => `
                    <div class="cart-item animate-fade-in">
                        <div class="item-image">
                            <img src="${item.product.image_url || 'https://via.placeholder.com/100'}" alt="${item.product.name}">
                        </div>
                        <div class="item-details">
                            <h3><a href="/product/${item.product_id}">${item.product.name}</a></h3>
                            <p class="item-price">${formatPrice(item.product.price)}</p>
                        </div>
                        <div class="item-actions">
                            <button class="remove-btn" onclick="removeCartItem(${item.id})" title="Remove">&times;</button>
                            <div class="quantity-selector">
                                <button onclick="updateCartQuantity(${item.id}, ${item.quantity - 1})">&minus;</button>
                                <span class="quantity-value">${item.quantity}</span>
                                <button onclick="updateCartQuantity(${item.id}, ${item.quantity + 1})">+</button>
                            </div>
                        </div>
                    </div>
                `).join('')}
            </div>

            <div class="cart-summary">
                <h2>Order Summary</h2>
                <div class="summary-row">
                    <span class="label">Subtotal (${cart.item_count} items)</span>
                    <span>${formatPrice(cart.total)}</span>
                </div>
                <div class="summary-row">
                    <span class="label">Shipping</span>
                    <span style="color:var(--success)">Free</span>
                </div>
                <div class="summary-row total">
                    <span>Total</span>
                    <span>${formatPrice(cart.total)}</span>
                </div>
                <a href="/checkout" class="btn btn-primary btn-block btn-lg" style="margin-top:var(--space-5)">
                    Proceed to Checkout
                </a>
                <a href="/products" class="btn btn-ghost btn-block" style="margin-top:var(--space-3)">
                    Continue Shopping
                </a>
            </div>
        </div>
    `;
}

async function updateCartQuantity(itemId, newQuantity) {
    try {
        if (newQuantity <= 0) {
            await apiCall(`/api/cart/${itemId}`, { method: 'DELETE' });
        } else {
            await apiCall(`/api/cart/${itemId}`, {
                method: 'PUT',
                body: JSON.stringify({ quantity: newQuantity })
            });
        }
        loadCart();
        updateCartBadge();
    } catch (error) {
        showToast(error.message, 'error');
    }
}

async function removeCartItem(itemId) {
    try {
        await apiCall(`/api/cart/${itemId}`, { method: 'DELETE' });
        showToast('Removed from cart');
        loadCart();
        updateCartBadge();
    } catch (error) {
        showToast(error.message, 'error');
    }
}

// ============================================================
// CHECKOUT (supports both logged-in and guest)
// ============================================================

let checkoutCart = null;

async function loadCheckout() {
    const container = document.getElementById('checkout-content');
    if (!container) return;

    try {
        checkoutCart = await apiCall('/api/cart');
        if (!checkoutCart.items || checkoutCart.items.length === 0) {
            window.location.href = '/cart';
            return;
        }
        renderCheckout();
    } catch {
        window.location.href = '/cart';
    }
}

function renderCheckout() {
    const container = document.getElementById('checkout-content');
    if (!container || !checkoutCart) return;

    const isGuest = !currentUser;

    container.innerHTML = `
        <div class="checkout-layout">
            <div class="form-section">
                <h2>${isGuest ? 'Your Details' : 'Shipping Information'}</h2>
                <form id="checkout-form" onsubmit="submitOrder(event)">
                    ${isGuest ? `
                        <div class="form-row">
                            <div class="form-group">
                                <label for="guest_name">Full Name *</label>
                                <input type="text" id="guest_name" required placeholder="Jane Doe">
                            </div>
                            <div class="form-group">
                                <label for="guest_phone">Phone *</label>
                                <input type="tel" id="guest_phone" required placeholder="+1 234 567 890">
                            </div>
                        </div>
                        <div class="form-group">
                            <label for="guest_email">Email *</label>
                            <input type="email" id="guest_email" required placeholder="you@example.com">
                            <p style="font-size:0.78rem; color:var(--text-tertiary); margin-top:4px">We'll send order updates here</p>
                        </div>
                    ` : `
                        <div class="form-group">
                            <label for="shipping_name">Full Name *</label>
                            <input type="text" id="shipping_name" required placeholder="Jane Doe" value="${currentUser.full_name || ''}">
                        </div>
                        <div class="form-group">
                            <label for="shipping_phone">Phone *</label>
                            <input type="tel" id="shipping_phone" required placeholder="+1 234 567 890">
                        </div>
                    `}

                    <div class="form-group">
                        <label for="shipping_address">Street Address *</label>
                        <input type="text" id="shipping_address" required placeholder="123 Main Street, Apt 4B">
                    </div>

                    <div class="form-group">
                        <label for="shipping_city">City *</label>
                        <input type="text" id="shipping_city" required placeholder="New York">
                    </div>

                    <div class="form-group">
                        <label for="notes">Order Notes (optional)</label>
                        <textarea id="notes" rows="2" placeholder="Any special instructions..."></textarea>
                    </div>

                    <button type="submit" class="btn btn-primary btn-block btn-lg" id="place-order-btn">
                        Place Order &mdash; ${formatPrice(checkoutCart.total)}
                    </button>

                    <p style="text-align:center; margin-top:var(--space-4); color:var(--text-tertiary); font-size:0.8rem">
                        Cash on delivery &middot; No payment required now
                    </p>
                </form>
            </div>

            <div class="cart-summary">
                <h2>Your Order</h2>
                ${checkoutCart.items.map(item => `
                    <div style="display:flex; gap:var(--space-3); margin-bottom:var(--space-4); padding-bottom:var(--space-4); border-bottom:1px solid var(--bg-tertiary)">
                        <div style="width:56px; height:56px; border-radius:var(--radius-md); overflow:hidden; background:var(--bg-tertiary); flex-shrink:0">
                            <img src="${item.product.image_url || 'https://via.placeholder.com/56'}" style="width:100%; height:100%; object-fit:cover">
                        </div>
                        <div style="flex:1">
                            <p style="font-weight:600; font-size:0.85rem">${item.product.name}</p>
                            <p style="color:var(--text-tertiary); font-size:0.8rem">Qty: ${item.quantity}</p>
                        </div>
                        <p style="font-weight:600; font-size:0.9rem">${formatPrice(item.product.price * item.quantity)}</p>
                    </div>
                `).join('')}

                <div class="summary-row">
                    <span class="label">Subtotal</span>
                    <span>${formatPrice(checkoutCart.total)}</span>
                </div>
                <div class="summary-row">
                    <span class="label">Shipping</span>
                    <span style="color:var(--success)">Free</span>
                </div>
                <div class="summary-row total">
                    <span>Total</span>
                    <span>${formatPrice(checkoutCart.total)}</span>
                </div>
            </div>
        </div>
    `;
}

async function submitOrder(event) {
    event.preventDefault();
    const btn = document.getElementById('place-order-btn');
    btn.disabled = true;
    btn.textContent = 'Processing...';

    try {
        let result;

        if (currentUser) {
            // Logged-in user checkout
            const orderData = {
                shipping_name: document.getElementById('shipping_name').value,
                shipping_address: document.getElementById('shipping_address').value,
                shipping_city: document.getElementById('shipping_city').value,
                shipping_phone: document.getElementById('shipping_phone').value,
                notes: document.getElementById('notes').value
            };
            result = await apiCall('/api/orders/checkout', {
                method: 'POST',
                body: JSON.stringify(orderData)
            });
        } else {
            // Guest checkout
            const orderData = {
                guest_name: document.getElementById('guest_name').value,
                guest_email: document.getElementById('guest_email').value,
                guest_phone: document.getElementById('guest_phone').value,
                shipping_address: document.getElementById('shipping_address').value,
                shipping_city: document.getElementById('shipping_city').value,
                notes: document.getElementById('notes').value
            };
            result = await apiCall('/api/orders/guest-checkout', {
                method: 'POST',
                body: JSON.stringify(orderData)
            });
        }

        showToast('Order placed successfully!');
        updateCartBadge();
        setTimeout(() => {
            window.location.href = `/order/${result.order_id}`;
        }, 800);

    } catch (error) {
        showToast(error.message, 'error');
        btn.disabled = false;
        btn.textContent = `Place Order`;
    }
}

// ============================================================
// ORDERS
// ============================================================

async function loadOrders() {
    const container = document.getElementById('orders-content');
    if (!container) return;

    // If logged in, load orders directly
    if (currentUser) {
        const form = document.getElementById('guest-tracking-form');
        if (form) form.style.display = 'none';
        try {
            const orders = await apiCall('/api/orders');
            renderOrders(orders);
        } catch {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">&#128230;</div>
                    <h2>No orders yet</h2>
                    <p>Start shopping to see your orders here!</p>
                    <a href="/products" class="btn btn-primary">Browse Products</a>
                </div>
            `;
        }
    } else {
        // Guest — show the tracking form; orders load after tracking
        container.innerHTML = '';
    }
}

function renderOrders(orders) {
    const container = document.getElementById('orders-content');
    if (!container) return;

    if (!orders || orders.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">&#128230;</div>
                <h2>No orders found</h2>
                <p>Start shopping to see your orders here!</p>
                <a href="/products" class="btn btn-primary">Browse Products</a>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="orders-list">
            ${orders.map(order => `
                <a href="/order/${order.id}" class="order-card animate-fade-in" style="text-decoration:none; color:inherit">
                    <div class="order-info">
                        <h3>Order #${order.id}</h3>
                        <div class="order-meta">
                            <span>${new Date(order.created_at).toLocaleDateString()}</span>
                            <span>${formatPrice(order.total_amount)}</span>
                        </div>
                    </div>
                    <span class="order-status-badge ${order.status}">
                        ${getStatusLabel(order.status)}
                    </span>
                </a>
            `).join('')}
        </div>
    `;
}

// Guest order tracking by email/phone
async function trackOrderByInfo(event) {
    event.preventDefault();
    const btn = document.getElementById('track-btn');
    btn.disabled = true;
    btn.textContent = 'Searching...';

    const email = document.getElementById('track-email').value.trim();
    const phone = document.getElementById('track-phone').value.trim();

    if (!email && !phone) {
        showToast('Please enter an email or phone number', 'error');
        btn.disabled = false;
        btn.textContent = 'Track Orders';
        return;
    }

    try {
        const orders = await apiCall('/api/orders/track', {
            method: 'POST',
            body: JSON.stringify({ email: email || null, phone: phone || null })
        });

        const container = document.getElementById('orders-content');
        renderOrders(orders);
        showToast(`Found ${orders.length} order(s)`);
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Track Orders';
    }
}

// ============================================================
// ORDER TRACKING
// ============================================================

async function loadOrderTracking() {
    const container = document.getElementById('tracking-content');
    if (!container) return;

    const pathParts = window.location.pathname.split('/');
    const orderId = pathParts[pathParts.length - 1];

    try {
        const tracking = await apiCall(`/api/orders/${orderId}/tracking`);
        renderTracking(tracking);
    } catch (error) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">&#128533;</div>
                <h2>Order not found</h2>
                <p>This order may not exist or doesn't belong to you.</p>
                <a href="/orders" class="btn btn-primary">View All Orders</a>
            </div>
        `;
    }
}

function renderTracking(tracking) {
    const container = document.getElementById('tracking-content');
    if (!container) return;

    const { order, history, estimated_delivery } = tracking;

    const statusOrder = ['pending', 'confirmed', 'shipped', 'out_for_delivery', 'delivered'];
    const currentIndex = statusOrder.indexOf(order.status);
    const progress = order.status === 'cancelled' ? 0 : ((currentIndex + 1) / statusOrder.length) * 100;

    container.innerHTML = `
        <div class="tracking-layout">
            <div>
                <div class="tracking-timeline" style="margin-bottom: var(--space-6)">
                    <h2 style="margin-bottom: var(--space-6); font-size:1.1rem; font-weight:700">Order Progress</h2>

                    <div class="progress-steps">
                        ${statusOrder.map((status, i) => `
                            <div class="progress-step ${i <= currentIndex ? 'completed' : ''} ${i === currentIndex ? 'active' : ''}">
                                <div class="step-dot"></div>
                                <span>${getStatusLabel(status)}</span>
                            </div>
                        `).join('')}
                    </div>

                    <div class="progress-line">
                        <div class="progress-fill" style="width: ${progress}%"></div>
                    </div>
                </div>

                <div class="tracking-timeline">
                    <h2 style="margin-bottom: var(--space-6); font-size:1.1rem; font-weight:700">Tracking History</h2>

                    <div class="timeline">
                        ${history.length > 0 ? history.slice().reverse().map((entry, i) => `
                            <div class="timeline-item ${i === 0 ? 'active' : 'completed'}">
                                <div class="timeline-dot"></div>
                                <div class="timeline-content">
                                    <h4>${getStatusLabel(entry.status)}</h4>
                                    <p>${entry.message || 'Status updated'}</p>
                                    <span class="time">${entry.created_at ? new Date(entry.created_at).toLocaleString() : ''}</span>
                                </div>
                            </div>
                        `).join('') : `
                            <div class="timeline-item active">
                                <div class="timeline-dot"></div>
                                <div class="timeline-content">
                                    <h4>Order Placed</h4>
                                    <p>Your order has been received</p>
                                </div>
                            </div>
                        `}
                    </div>
                </div>
            </div>

            <div>
                <div class="cart-summary">
                    <h2>Order #${order.id}</h2>

                    <div style="margin: var(--space-4) 0">
                        <span class="order-status-badge ${order.status}" style="font-size:0.8rem">
                            ${getStatusLabel(order.status)}
                        </span>
                    </div>

                    <div class="summary-row">
                        <span class="label">Order Date</span>
                        <span>${new Date(order.created_at).toLocaleDateString()}</span>
                    </div>

                    <div class="summary-row">
                        <span class="label">Est. Delivery</span>
                        <span style="font-weight:600">${estimated_delivery}</span>
                    </div>

                    <div style="margin-top:var(--space-5); padding-top:var(--space-4); border-top:1px solid var(--bg-tertiary)">
                        <p style="font-size:0.78rem; font-weight:600; color:var(--text-tertiary); margin-bottom:var(--space-2); text-transform:uppercase; letter-spacing:0.06em">Shipping to</p>
                        <p style="color:var(--text-secondary); font-size:0.88rem; line-height:1.6">
                            ${order.shipping_name || ''}<br>
                            ${order.shipping_address || ''}<br>
                            ${order.shipping_city || ''}
                        </p>
                    </div>

                    ${order.shipping_phone ? `
                        <div style="margin-top:var(--space-4); padding-top:var(--space-4); border-top:1px solid var(--bg-tertiary)">
                            <p style="font-size:0.78rem; font-weight:600; color:var(--text-tertiary); margin-bottom:var(--space-2); text-transform:uppercase; letter-spacing:0.06em">Contact</p>
                            <p style="color:var(--text-secondary); font-size:0.88rem">${order.shipping_phone}</p>
                        </div>
                    ` : ''}

                    <div class="summary-row total" style="margin-top:var(--space-5)">
                        <span>Total</span>
                        <span>${formatPrice(order.total_amount)}</span>
                    </div>

                    <a href="/orders" class="btn btn-secondary btn-block" style="margin-top:var(--space-5)">
                        Back to Orders
                    </a>
                </div>
            </div>
        </div>
    `;
}

// ============================================================
// AUTH
// ============================================================

async function handleLogin(event) {
    event.preventDefault();
    const btn = document.getElementById('login-btn');
    btn.disabled = true;
    btn.textContent = 'Signing in...';

    try {
        await apiCall('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({
                username: document.getElementById('username').value,
                password: document.getElementById('password').value
            })
        });
        showToast('Welcome back!');
        setTimeout(() => window.location.href = '/', 500);
    } catch (error) {
        showToast(error.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Sign In';
    }
}

async function handleRegister(event) {
    event.preventDefault();
    const btn = document.getElementById('register-btn');
    btn.disabled = true;
    btn.textContent = 'Creating account...';

    try {
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirm_password').value;

        if (password !== confirmPassword) {
            throw new Error('Passwords do not match');
        }

        await apiCall('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({
                username: document.getElementById('username').value,
                email: document.getElementById('email').value,
                full_name: document.getElementById('full_name').value,
                password: password,
                phone: document.getElementById('phone').value,
                address: document.getElementById('address').value,
                city: document.getElementById('city').value
            })
        });

        showToast('Account created! Please sign in.');
        setTimeout(() => window.location.href = '/login', 1000);
    } catch (error) {
        showToast(error.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Create Account';
    }
}

// ============================================================
// ADMIN DASHBOARD
// ============================================================

let adminData = null;
let adminOrdersData = [];

async function loadAdminDashboard() {
    try {
        adminData = await apiCall('/api/admin/dashboard');
        renderAdminStats(adminData);
        renderStatusBreakdown(adminData.orders_by_status);
        renderTopCustomers(adminData.orders_per_user);
        renderRecentOrders(adminData.recent_orders);
        renderGuestOrders(adminData.guest_orders);
    } catch (error) {
        console.error('Failed to load admin dashboard:', error);
        showToast('Failed to load dashboard data', 'error');
    }
}

function renderAdminStats(data) {
    const container = document.getElementById('admin-stats');
    if (!container) return;

    container.innerHTML = `
        <div class="stat-card animate-fade-in-up">
            <div class="stat-icon" style="background:rgba(37,99,235,.1); color:var(--info)">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4-4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>
            </div>
            <div class="stat-info">
                <span class="stat-value">${data.total_users}</span>
                <span class="stat-label">Registered Users</span>
            </div>
        </div>
        <div class="stat-card animate-fade-in-up">
            <div class="stat-icon" style="background:rgba(22,163,74,.1); color:var(--success)">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
            </div>
            <div class="stat-info">
                <span class="stat-value">${data.total_orders}</span>
                <span class="stat-label">Total Orders</span>
            </div>
        </div>
        <div class="stat-card animate-fade-in-up">
            <div class="stat-icon" style="background:rgba(217,119,6,.1); color:var(--accent)">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>
            </div>
            <div class="stat-info">
                <span class="stat-value">${formatPrice(data.total_revenue)}</span>
                <span class="stat-label">Total Revenue</span>
            </div>
        </div>
        <div class="stat-card animate-fade-in-up">
            <div class="stat-icon" style="background:rgba(139,92,246,.1); color:#8B5CF6">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/></svg>
            </div>
            <div class="stat-info">
                <span class="stat-value">${data.active_products}</span>
                <span class="stat-label">Active Products</span>
            </div>
        </div>
        <div class="stat-card animate-fade-in-up">
            <div class="stat-icon" style="background:rgba(234,179,8,.1); color:#CA8A04">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </div>
            <div class="stat-info">
                <span class="stat-value">${data.low_stock_products}</span>
                <span class="stat-label">Low Stock Items</span>
            </div>
        </div>
        <div class="stat-card animate-fade-in-up">
            <div class="stat-icon" style="background:rgba(220,38,38,.1); color:var(--error)">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>
            </div>
            <div class="stat-info">
                <span class="stat-value">${data.guest_order_count}</span>
                <span class="stat-label">Guest Orders</span>
            </div>
        </div>
        <div class="stat-card animate-fade-in-up">
            <div class="stat-icon" style="background:rgba(5,150,105,.1); color:#059669">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            </div>
            <div class="stat-info">
                <span class="stat-value">${formatPrice(data.average_order_value)}</span>
                <span class="stat-label">Avg Order Value</span>
            </div>
        </div>
    `;
}

function renderStatusBreakdown(statuses) {
    const container = document.getElementById('status-breakdown');
    if (!container) return;

    const total = Object.values(statuses).reduce((a, b) => a + b, 0);
    if (total === 0) {
        container.innerHTML = '<p style="color:var(--text-tertiary); font-size:0.9rem">No orders yet</p>';
        return;
    }

    const colors = {
        'pending': '#EAB308',
        'confirmed': '#2563EB',
        'shipped': '#8B5CF6',
        'out_for_delivery': '#F97316',
        'delivered': '#16A34A',
        'cancelled': '#DC2626'
    };

    container.innerHTML = Object.entries(statuses).map(([status, count]) => {
        const pct = ((count / total) * 100).toFixed(1);
        return `
            <div class="status-bar-row">
                <div class="status-bar-label">
                    <span class="status-dot" style="background:${colors[status] || '#999'}"></span>
                    <span>${getStatusLabel(status)}</span>
                    <span class="status-bar-count">${count}</span>
                </div>
                <div class="status-bar-track">
                    <div class="status-bar-fill" style="width:${pct}%; background:${colors[status] || '#999'}"></div>
                </div>
            </div>
        `;
    }).join('');
}

function renderTopCustomers(users) {
    const container = document.getElementById('top-customers');
    if (!container) return;

    if (!users || users.length === 0) {
        container.innerHTML = '<p style="color:var(--text-tertiary); font-size:0.9rem">No customers yet</p>';
        return;
    }

    container.innerHTML = `
        <div class="admin-table">
            <div class="admin-table-header">
                <span>User</span>
                <span>Orders</span>
            </div>
            ${users.map((u, i) => `
                <div class="admin-table-row">
                    <div style="display:flex; align-items:center; gap:var(--space-3)">
                        <span class="rank-badge">#${i + 1}</span>
                        <div>
                            <p style="font-weight:600; font-size:0.88rem">${u.full_name || u.username}</p>
                            <p style="font-size:0.78rem; color:var(--text-tertiary)">${u.email}</p>
                        </div>
                    </div>
                    <span class="count-badge">${u.order_count}</span>
                </div>
            `).join('')}
        </div>
    `;
}

function renderRecentOrders(orders) {
    const container = document.getElementById('recent-orders-table');
    if (!container) return;

    if (!orders || orders.length === 0) {
        container.innerHTML = '<p style="color:var(--text-tertiary); font-size:0.9rem">No orders yet</p>';
        return;
    }

    container.innerHTML = `
        <div class="admin-table">
            <div class="admin-table-header">
                <span>Order</span>
                <span>Customer</span>
                <span>Amount</span>
                <span>Status</span>
                <span>Date</span>
            </div>
            ${orders.map(o => `
                <div class="admin-table-row">
                    <span style="font-weight:600">#${o.id}</span>
                    <span style="font-size:0.85rem">${o.guest_email || 'Registered User'}</span>
                    <span style="font-weight:600">${formatPrice(o.total_amount)}</span>
                    <span class="order-status-badge ${o.status}">${getStatusLabel(o.status)}</span>
                    <span style="font-size:0.82rem; color:var(--text-tertiary)">${o.created_at ? new Date(o.created_at).toLocaleDateString() : ''}</span>
                </div>
            `).join('')}
        </div>
    `;
}

function renderGuestOrders(orders) {
    const container = document.getElementById('guest-orders-table');
    if (!container) return;

    if (!orders || orders.length === 0) {
        container.innerHTML = '<p style="color:var(--text-tertiary); font-size:0.9rem">No guest orders</p>';
        return;
    }

    container.innerHTML = `
        <div class="admin-table">
            <div class="admin-table-header">
                <span>Order</span>
                <span>Email</span>
                <span>Phone</span>
                <span>Amount</span>
                <span>Status</span>
            </div>
            ${orders.map(o => `
                <div class="admin-table-row">
                    <span style="font-weight:600">#${o.id}</span>
                    <span style="font-size:0.85rem">${o.guest_email || '-'}</span>
                    <span style="font-size:0.85rem">${o.guest_phone || '-'}</span>
                    <span style="font-weight:600">${formatPrice(o.total_amount)}</span>
                    <span class="order-status-badge ${o.status}">${getStatusLabel(o.status)}</span>
                </div>
            `).join('')}
        </div>
    `;
}

function switchAdminTab(tab, btn) {
    // Update tab buttons
    document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');

    // Update tab content
    document.querySelectorAll('.admin-tab-content').forEach(c => {
        c.style.display = 'none';
        c.classList.remove('active');
    });
    const content = document.getElementById(`admin-tab-${tab}`);
    if (content) {
        content.style.display = '';
        content.classList.add('active');
    }

    // Load data for specific tabs
    if (tab === 'orders') loadAdminOrders();
    if (tab === 'users') loadAdminUsers();
    if (tab === 'products') loadAdminProducts();
}

async function loadAdminOrders(status = '') {
    const container = document.getElementById('admin-orders-table');
    if (!container) return;

    container.innerHTML = '<p style="color:var(--text-tertiary); font-size:0.9rem">Loading...</p>';

    try {
        const endpoint = status ? `/api/admin/orders?status=${status}` : '/api/admin/orders';
        adminOrdersData = await apiCall(endpoint);
        renderAdminOrdersTable(adminOrdersData);
    } catch (error) {
        container.innerHTML = '<p style="color:var(--error); font-size:0.9rem">Failed to load orders</p>';
    }
}

function filterAdminOrders(status) {
    loadAdminOrders(status);
}

function renderAdminOrdersTable(orders) {
    const container = document.getElementById('admin-orders-table');
    if (!container) return;

    if (!orders || orders.length === 0) {
        container.innerHTML = '<p style="color:var(--text-tertiary); font-size:0.9rem">No orders found</p>';
        return;
    }

    container.innerHTML = `
        <div class="admin-table">
            <div class="admin-table-header">
                <span>Order</span>
                <span>Customer</span>
                <span>Items</span>
                <span>Amount</span>
                <span>Status</span>
                <span>Date</span>
                <span>Action</span>
            </div>
            ${orders.map(o => `
                <div class="admin-table-row">
                    <span style="font-weight:600">#${o.id}</span>
                    <span style="font-size:0.85rem">${o.shipping_name || o.guest_email || 'N/A'}</span>
                    <span style="font-size:0.85rem">${o.items ? o.items.length : 0} item(s)</span>
                    <span style="font-weight:600">${formatPrice(o.total_amount)}</span>
                    <span class="order-status-badge ${o.status}">${getStatusLabel(o.status)}</span>
                    <span style="font-size:0.82rem; color:var(--text-tertiary)">${o.created_at ? new Date(o.created_at).toLocaleDateString() : ''}</span>
                    <select class="admin-status-select" onchange="updateAdminOrderStatus(${o.id}, this.value)">
                        <option value="pending" ${o.status === 'pending' ? 'selected' : ''}>Pending</option>
                        <option value="confirmed" ${o.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
                        <option value="shipped" ${o.status === 'shipped' ? 'selected' : ''}>Shipped</option>
                        <option value="out_for_delivery" ${o.status === 'out_for_delivery' ? 'selected' : ''}>Out for Delivery</option>
                        <option value="delivered" ${o.status === 'delivered' ? 'selected' : ''}>Delivered</option>
                        <option value="cancelled" ${o.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                    </select>
                </div>
            `).join('')}
        </div>
    `;
}

async function updateAdminOrderStatus(orderId, status) {
    try {
        await apiCall(`/api/admin/orders/${orderId}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status })
        });
        showToast(`Order #${orderId} updated to ${getStatusLabel(status)}`);
        // Refresh dashboard data
        loadAdminDashboard();
    } catch (error) {
        showToast('Failed to update order status', 'error');
    }
}

async function loadAdminUsers() {
    const container = document.getElementById('admin-users-table');
    if (!container) return;

    container.innerHTML = '<p style="color:var(--text-tertiary); font-size:0.9rem">Loading...</p>';

    try {
        const users = await apiCall('/api/admin/users');
        renderAdminUsersTable(users);
    } catch (error) {
        container.innerHTML = '<p style="color:var(--error); font-size:0.9rem">Failed to load users</p>';
    }
}

function renderAdminUsersTable(users) {
    const container = document.getElementById('admin-users-table');
    if (!container) return;

    if (!users || users.length === 0) {
        container.innerHTML = '<p style="color:var(--text-tertiary); font-size:0.9rem">No users yet</p>';
        return;
    }

    container.innerHTML = `
        <div class="admin-table">
            <div class="admin-table-header">
                <span>User</span>
                <span>Email</span>
                <span>Phone</span>
                <span>City</span>
                <span>Orders</span>
                <span>Total Spent</span>
                <span>Joined</span>
            </div>
            ${users.map(u => `
                <div class="admin-table-row">
                    <div>
                        <p style="font-weight:600; font-size:0.88rem">${u.full_name || u.username}</p>
                        <p style="font-size:0.75rem; color:var(--text-tertiary)">@${u.username}</p>
                    </div>
                    <span style="font-size:0.85rem">${u.email}</span>
                    <span style="font-size:0.85rem">${u.phone || '-'}</span>
                    <span style="font-size:0.85rem">${u.city || '-'}</span>
                    <span class="count-badge">${u.order_count}</span>
                    <span style="font-weight:600; font-size:0.88rem">${formatPrice(u.total_spent)}</span>
                    <span style="font-size:0.82rem; color:var(--text-tertiary)">${u.created_at ? new Date(u.created_at).toLocaleDateString() : ''}</span>
                </div>
            `).join('')}
        </div>
    `;
}

async function loadAdminProducts() {
    const container = document.getElementById('admin-products-table');
    if (!container) return;

    container.innerHTML = '<p style="color:var(--text-tertiary); font-size:0.9rem">Loading...</p>';

    try {
        const products = await apiCall('/api/admin/products');
        renderAdminProductsTable(products);
    } catch (error) {
        container.innerHTML = '<p style="color:var(--error); font-size:0.9rem">Failed to load products</p>';
    }
}

function renderAdminProductsTable(products) {
    const container = document.getElementById('admin-products-table');
    if (!container) return;

    if (!products || products.length === 0) {
        container.innerHTML = '<p style="color:var(--text-tertiary); font-size:0.9rem">No products yet</p>';
        return;
    }

    container.innerHTML = `
        <div class="admin-table">
            <div class="admin-table-header">
                <span>Product</span>
                <span>Category</span>
                <span>Price</span>
                <span>Stock</span>
                <span>Sold</span>
                <span>Rating</span>
            </div>
            ${products.map(p => `
                <div class="admin-table-row">
                    <span style="font-weight:600; font-size:0.88rem">${p.name}</span>
                    <span style="font-size:0.82rem; color:var(--text-tertiary)">${p.category || '-'}</span>
                    <span style="font-weight:600">${formatPrice(p.price)}</span>
                    <span class="stock-badge ${p.stock < 10 ? 'low-stock' : ''}">${p.stock}</span>
                    <span class="count-badge">${p.total_sold}</span>
                    <span style="font-size:0.85rem">${getStarRating(p.rating)} ${p.rating}</span>
                </div>
            `).join('')}
        </div>
    `;
}

// ============================================================
// AI SHOPPING AGENT
// ============================================================

let agentChatOpen = false;
let agentSessionId = 'agent_' + Math.random().toString(36).slice(2, 10);

/** Build the chat widget and attach it to the DOM */
function initAgentWidget() {
    // Prevent duplicates
    if (document.getElementById('agent-fab')) return;

    // FAB
    const fab = document.createElement('button');
    fab.id = 'agent-fab';
    fab.className = 'agent-fab';
    fab.innerHTML = '🤖<span class="fab-dot"></span>';
    fab.setAttribute('aria-label', 'Open shopping assistant');
    fab.onclick = toggleAgentChat;
    document.body.appendChild(fab);

    // Chat window
    const win = document.createElement('div');
    win.id = 'agent-chat-window';
    win.className = 'agent-chat-window';
    win.style.display = 'none';
    win.innerHTML = `
        <div class="agent-header">
            <div class="agent-avatar">🛍️</div>
            <div class="agent-header-info">
                <h4>ShopEase Assistant</h4>
                <p>Ask me anything about our products</p>
            </div>
            <button class="agent-close-btn" onclick="toggleAgentChat()" aria-label="Close chat">×</button>
        </div>
        <div class="agent-messages" id="agent-messages"></div>
        <div class="agent-quick-actions" id="agent-quick-actions"></div>
        <div class="agent-input-area">
            <input type="text" id="agent-input" placeholder="Search products, ask questions..."
                   autocomplete="off" onkeydown="if(event.key==='Enter')sendAgentMessage()">
            <button class="agent-send-btn" id="agent-send-btn" onclick="sendAgentMessage()" aria-label="Send">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
            </button>
        </div>
    `;
    document.body.appendChild(win);

    // Send greeting on first open
    sendAgentChat('hello');
}

function toggleAgentChat() {
    const win = document.getElementById('agent-chat-window');
    const fab = document.getElementById('agent-fab');
    if (!win || !fab) return;

    agentChatOpen = !agentChatOpen;
    win.style.display = agentChatOpen ? 'flex' : 'none';
    fab.innerHTML = agentChatOpen
        ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
        : '🤖<span class="fab-dot"></span>';

    if (agentChatOpen) {
        const input = document.getElementById('agent-input');
        if (input) input.focus();
    }
}

function appendAgentMsg(text, sender) {
    const container = document.getElementById('agent-messages');
    if (!container) return;

    const div = document.createElement('div');
    div.className = `agent-msg ${sender}`;
    // Basic markdown-ish bold support
    let html = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    // Handle newlines
    html = html.replace(/\n/g, '<br>');
    div.innerHTML = html;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
    return div;
}

function showAgentProducts(products) {
    const container = document.getElementById('agent-messages');
    if (!container || !products.length) return;

    const wrap = document.createElement('div');
    wrap.className = 'agent-products';

    products.forEach((p, i) => {
        const card = document.createElement('div');
        card.className = 'agent-product-card';
        card.onclick = () => {
            document.getElementById('agent-input').value = String(i + 1);
            sendAgentMessage();
        };
        card.innerHTML = `
            <div class="agent-product-img">
                <img src="${p.image_url || 'https://via.placeholder.com/52'}" alt="${p.name}">
            </div>
            <div class="agent-product-info">
                <div class="agent-product-num">#${i + 1}</div>
                <div class="agent-product-name">${p.name}</div>
                <div style="display:flex;gap:var(--space-3);align-items:center;margin-top:2px">
                    <span class="agent-product-price">${formatPrice(p.price)}</span>
                    <span class="agent-product-stock">${p.stock > 0 ? 'In stock' : 'Out of stock'}</span>
                </div>
            </div>
        `;
        wrap.appendChild(card);
    });

    container.appendChild(wrap);
    container.scrollTop = container.scrollHeight;
}

function showAgentActions(actions) {
    const container = document.getElementById('agent-quick-actions');
    if (!container || !actions.length) return;

    container.innerHTML = '';
    actions.forEach(a => {
        const btn = document.createElement('button');
        btn.className = 'agent-action-btn';
        btn.textContent = a.label;
        if (a.type === 'navigate' && a.url) {
            btn.onclick = () => { window.location.href = a.url; };
        } else if (a.type === 'search') {
            btn.onclick = () => {
                document.getElementById('agent-input').value = '';
                document.getElementById('agent-input').focus();
            };
        }
        container.appendChild(btn);
    });
}

function showAgentTyping() {
    const container = document.getElementById('agent-messages');
    if (!container) return null;
    const el = document.createElement('div');
    el.className = 'agent-typing';
    el.id = 'agent-typing';
    el.innerHTML = '<span></span><span></span><span></span>';
    container.appendChild(el);
    container.scrollTop = container.scrollHeight;
    return el;
}

function removeAgentTyping() {
    const el = document.getElementById('agent-typing');
    if (el) el.remove();
}

async function sendAgentChat(message) {
    const input = document.getElementById('agent-input');
    const sendBtn = document.getElementById('agent-send-btn');
    if (!message && input) message = input.value.trim();
    if (!message) return;

    // Show user message
    appendAgentMsg(message, 'user');
    if (input) { input.value = ''; input.disabled = true; }
    if (sendBtn) sendBtn.disabled = true;

    // Clear quick actions
    const qa = document.getElementById('agent-quick-actions');
    if (qa) qa.innerHTML = '';

    // Typing indicator
    showAgentTyping();

    try {
        const res = await apiCall('/api/agent/chat', {
            method: 'POST',
            body: JSON.stringify({ message, session_id: agentSessionId }),
        });

        removeAgentTyping();
        appendAgentMsg(res.reply, 'bot');
        if (res.products && res.products.length) showAgentProducts(res.products);
        if (res.actions && res.actions.length) showAgentActions(res.actions);
    } catch (err) {
        removeAgentTyping();
        appendAgentMsg('Sorry, something went wrong. Please try again.', 'bot');
    } finally {
        if (input) { input.disabled = false; input.focus(); }
        if (sendBtn) sendBtn.disabled = false;
    }
}

// Alias so inline onclick works
const sendAgentMessage = sendAgentChat;

// ============================================================
// INITIALIZATION
// ============================================================

document.addEventListener('DOMContentLoaded', async () => {
    // Navbar scroll effect
    const navbar = document.getElementById('navbar');
    if (navbar) {
        window.addEventListener('scroll', () => {
            navbar.classList.toggle('scrolled', window.scrollY > 10);
        });
    }

    // Auth check
    await checkAuth();
    await updateCartBadge();

    // Init AI Shopping Agent
    initAgentWidget();

    // Page-specific init
    const page = document.body.dataset.page;

    switch (page) {
        case 'home':
            loadProducts();
            break;
        case 'products':
            loadProducts();
            break;
        case 'product-detail':
            loadProductDetail();
            break;
        case 'cart':
            loadCart();
            break;
        case 'checkout':
            loadCheckout();
            break;
        case 'orders':
            loadOrders();
            break;
        case 'order-tracking':
            loadOrderTracking();
            break;
        case 'admin':
            loadAdminDashboard();
            break;
    }
});
