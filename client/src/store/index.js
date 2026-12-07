import { configureStore, createSlice } from '@reduxjs/toolkit';

const getStoredUser = () => {
  try {
    const raw = localStorage.getItem('sf_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const getInitialTheme = () => {
  try {
    return localStorage.getItem('sf_theme') || 'light';
  } catch {
    return 'light';
  }
};

const getStoredJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

// 1. Auth Slice
const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: getStoredUser(),
    isAuthenticated: Boolean(getStoredUser() && localStorage.getItem('sf_access_token')),
  },
  reducers: {
    setCredentials(state, action) {
      const { user, accessToken, refreshToken, csrfToken } = action.payload;
      state.user = user;
      state.isAuthenticated = true;
      localStorage.setItem('sf_user', JSON.stringify(user));
      if (accessToken) localStorage.setItem('sf_access_token', accessToken);
      if (refreshToken) localStorage.setItem('sf_refresh_token', refreshToken);
      if (csrfToken) localStorage.setItem('sf_csrf_token', csrfToken);
    },
    updateUserProfile(state, action) {
      state.user = { ...state.user, ...action.payload };
      localStorage.setItem('sf_user', JSON.stringify(state.user));
    },
    clearCredentials(state) {
      state.user = null;
      state.isAuthenticated = false;
      localStorage.removeItem('sf_user');
      localStorage.removeItem('sf_access_token');
      localStorage.removeItem('sf_refresh_token');
      localStorage.removeItem('sf_csrf_token');
    },
  },
});

// 2. UI & Warehouse Context Slice
const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    sidebarCollapsed: false,
    mobileSidebarOpen: false,
    theme: getInitialTheme(),
    selectedWarehouseId: localStorage.getItem('sf_warehouse_id') || '',
    commandPaletteOpen: false,
    deliveryPincode: localStorage.getItem('sf_pincode') || '400093',
    deliveryCity: localStorage.getItem('sf_city') || 'Mumbai',
  },
  reducers: {
    toggleSidebar(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    setMobileSidebarOpen(state, action) {
      state.mobileSidebarOpen = Boolean(action.payload);
    },
    setTheme(state, action) {
      state.theme = action.payload;
      localStorage.setItem('sf_theme', action.payload);
      if (action.payload === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    },
    toggleTheme(state) {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      state.theme = next;
      localStorage.setItem('sf_theme', next);
      if (next === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    },
    setSelectedWarehouseId(state, action) {
      state.selectedWarehouseId = action.payload || '';
      localStorage.setItem('sf_warehouse_id', action.payload || '');
    },
    setCommandPaletteOpen(state, action) {
      state.commandPaletteOpen = Boolean(action.payload);
    },
    setDeliveryLocation(state, action) {
      const { pincode, city } = action.payload;
      state.deliveryPincode = pincode || '400093';
      state.deliveryCity = city || 'Mumbai';
      localStorage.setItem('sf_pincode', state.deliveryPincode);
      localStorage.setItem('sf_city', state.deliveryCity);
    },
  },
});

// 3. Customer Storefront Cart, Guest Wishlist & Recently Viewed Slice
const storeCartSlice = createSlice({
  name: 'storeCart',
  initialState: {
    guestItems: getStoredJson('sf_guest_cart', []), // [{ product, productId, quantity, savedForLater }]
    guestWishlist: getStoredJson('sf_guest_wishlist', []), // [product]
    recentlyViewed: getStoredJson('sf_recently_viewed', []), // [product]
  },
  reducers: {
    addGuestCartItem(state, action) {
      const { product, quantity = 1 } = action.payload;
      const existing = state.guestItems.find((i) => i.productId === product._id);
      const maxStock = product.availableStock ?? product.totalStock ?? 10;
      if (existing) {
        existing.quantity = Math.min(maxStock, existing.quantity + Number(quantity));
        existing.savedForLater = false;
      } else {
        state.guestItems.push({
          productId: product._id,
          product,
          quantity: Math.min(maxStock, Number(quantity)),
          savedForLater: false,
        });
      }
      localStorage.setItem('sf_guest_cart', JSON.stringify(state.guestItems));
    },
    updateGuestCartItem(state, action) {
      const { productId, quantity, savedForLater } = action.payload;
      const item = state.guestItems.find((i) => i.productId === productId);
      if (!item) return;
      if (quantity !== undefined) {
        if (Number(quantity) <= 0) {
          state.guestItems = state.guestItems.filter((i) => i.productId !== productId);
        } else {
          item.quantity = Number(quantity);
        }
      }
      if (savedForLater !== undefined) {
        item.savedForLater = Boolean(savedForLater);
      }
      localStorage.setItem('sf_guest_cart', JSON.stringify(state.guestItems));
    },
    removeGuestCartItem(state, action) {
      state.guestItems = state.guestItems.filter((i) => i.productId !== action.payload);
      localStorage.setItem('sf_guest_cart', JSON.stringify(state.guestItems));
    },
    clearGuestCart(state) {
      state.guestItems = [];
      localStorage.removeItem('sf_guest_cart');
    },
    toggleGuestWishlist(state, action) {
      const product = action.payload;
      const exists = state.guestWishlist.some((p) => p._id === product._id);
      if (exists) {
        state.guestWishlist = state.guestWishlist.filter((p) => p._id !== product._id);
      } else {
        state.guestWishlist.unshift(product);
      }
      localStorage.setItem('sf_guest_wishlist', JSON.stringify(state.guestWishlist));
    },
    recordRecentlyViewed(state, action) {
      const product = action.payload;
      if (!product || !product._id) return;
      state.recentlyViewed = [
        product,
        ...state.recentlyViewed.filter((p) => p._id !== product._id),
      ].slice(0, 10);
      localStorage.setItem('sf_recently_viewed', JSON.stringify(state.recentlyViewed));
    },
  },
});

// 4. Offline POS Billing Shopping Cart Slice
const posSlice = createSlice({
  name: 'pos',
  initialState: {
    items: [],
    selectedCustomerId: '',
    paymentMethod: 'UPI',
    additionalCharges: 0,
    notes: '',
    supplyType: 'INTRA_STATE',
  },
  reducers: {
    addToCart(state, action) {
      const product = action.payload;
      const existing = state.items.find((i) => i.productId === product._id);
      const maxStock = product.availableStock ?? product.totalStock ?? 0;

      if (existing) {
        if (existing.quantity < maxStock) {
          existing.quantity += 1;
        }
      } else if (maxStock > 0) {
        state.items.push({
          productId: product._id,
          name: product.name,
          sku: product.sku,
          barcode: product.barcode,
          unit: product.unit || 'pcs',
          sellingPrice: Number(product.sellingPrice) || 0,
          taxRate: Number(product.taxRate ?? 18),
          maxStock,
          quantity: 1,
          discount: 0,
        });
      }
    },
    updateCartQuantity(state, action) {
      const { productId, quantity } = action.payload;
      const item = state.items.find((i) => i.productId === productId);
      if (!item) return;
      const nextQty = Number(quantity);
      if (nextQty <= 0) {
        state.items = state.items.filter((i) => i.productId !== productId);
      } else {
        item.quantity = Math.min(nextQty, item.maxStock);
      }
    },
    updateCartDiscount(state, action) {
      const { productId, discount } = action.payload;
      const item = state.items.find((i) => i.productId === productId);
      if (!item) return;
      const maxDiscount = item.sellingPrice * item.quantity;
      item.discount = Math.min(Math.max(0, Number(discount) || 0), maxDiscount);
    },
    removeFromCart(state, action) {
      state.items = state.items.filter((i) => i.productId !== action.payload);
    },
    setPosCustomer(state, action) {
      state.selectedCustomerId = action.payload || '';
    },
    setPosPaymentMethod(state, action) {
      state.paymentMethod = action.payload;
    },
    setPosAdditionalCharges(state, action) {
      state.additionalCharges = Math.max(0, Number(action.payload) || 0);
    },
    setPosSupplyType(state, action) {
      state.supplyType = action.payload;
    },
    setPosNotes(state, action) {
      state.notes = action.payload;
    },
    clearCart(state) {
      state.items = [];
      state.selectedCustomerId = '';
      state.additionalCharges = 0;
      state.notes = '';
    },
  },
});

export const { setCredentials, updateUserProfile, clearCredentials } = authSlice.actions;
export const setUser = updateUserProfile;
export const {
  toggleSidebar,
  setMobileSidebarOpen,
  setTheme,
  toggleTheme,
  setSelectedWarehouseId,
  setCommandPaletteOpen,
  setDeliveryLocation,
} = uiSlice.actions;
export const {
  addGuestCartItem,
  updateGuestCartItem,
  removeGuestCartItem,
  clearGuestCart,
  toggleGuestWishlist,
  recordRecentlyViewed,
} = storeCartSlice.actions;
export const {
  addToCart,
  updateCartQuantity,
  updateCartDiscount,
  removeFromCart,
  setPosCustomer,
  setPosPaymentMethod,
  setPosAdditionalCharges,
  setPosSupplyType,
  setPosNotes,
  clearCart,
} = posSlice.actions;

export const store = configureStore({
  reducer: {
    auth: authSlice.reducer,
    ui: uiSlice.reducer,
    storeCart: storeCartSlice.reducer,
    pos: posSlice.reducer,
  },
});
