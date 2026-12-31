import api from '../../shared/utils/api.js';

// Generate or retrieve session ID for anonymous cart tracking
const getSessionId = () => {
  let sessionId = localStorage.getItem('slt_session_id');
  if (!sessionId) {
    sessionId = 'sess_' + Math.random().toString(36).substring(2, 11) + Date.now();
    localStorage.setItem('slt_session_id', sessionId);
  }
  return sessionId;
};

// Helper headers for cart calls
const getCartConfig = () => ({
  headers: {
    'x-session-id': getSessionId(),
  },
});

/**
 * Fetch all active products from Product Hub (no mock fallback).
 * Request failures are thrown so the page can offer a retry.
 */
export const getProducts = async (params = {}) => {
  const response = await api.get('/products', { params });
  const rawList = response.data?.data || response.data?.products || [];

  const products = rawList.map((p) => {
    const img = p.bannerUrl || p.image || p.imageUrl || '';
    const price = Number(p.monthlyPrice ?? p.price ?? 0) || 0;
    return { ...p, monthlyPrice: price, price, bannerUrl: img, image: img };
  });

  return { ...response.data, data: products, products };
};

/** Why a request failed, for LoadErrorCard: the customer is offline, or the service is down. */
export const getLoadErrorReason = (err) =>
  !err.response && navigator.onLine === false ? 'offline' : 'unavailable';

/**
 * Fetch a single product by ID. Failures are returned as { success: false }, not thrown.
 */
export const getProductById = async (id) => {
  const cleanId = String(id || '').trim();
  if (!cleanId) return { success: false, notFound: true, data: null };

  try {
    const response = await api.get(`/products/${encodeURIComponent(cleanId)}`);
    if (response.data?.data) return response.data;
    return { success: false, notFound: true, data: null };
  } catch (err) {
    console.warn('Backend /products/:id unavailable.');
    return {
      success: false,
      notFound: err?.response?.status === 404,
      error: err?.response?.status !== 404,
      message: err?.response?.data?.message || 'Unable to load product.',
      data: null,
    };
  }
};

/**
 * Fetch deep product specifications, fixed terms, and tables via the backend Product Info Hub proxy
 * (GET /api/products/:productId/details).
 */
export const getProductDetails = async (productId, options = {}) => {
  const cleanId = String(productId || '').trim();
  if (!cleanId) {
    return {
      success: false,
      source: 'INVALID_ID',
      message: 'Invalid product ID.',
      product: null,
      tables: [],
    };
  }

  try {
    const config = options.signal ? { signal: options.signal } : undefined;
    const response = await api.get(`/products/${encodeURIComponent(cleanId)}/details`, config);
    const payload = response?.data || {};
    const product = payload.product || payload.data || null;

    if (payload.success && product) {
      const img = product.bannerUrl || product.image || product.imageUrl || '';
      return {
        ...payload,
        success: true,
        product: { ...product, bannerUrl: img, image: img },
        tables: Array.isArray(payload.tables) ? payload.tables : [],
      };
    }

    return {
      success: false,
      source: payload.source || 'NOTICE',
      message:
        payload.message ||
        'Detailed specifications are currently unavailable from Product Info Hub.',
      product: null,
      tables: [],
      data: null,
    };
  } catch (backendErr) {
    if (
      backendErr?.name === 'CanceledError' ||
      backendErr?.name === 'AbortError' ||
      backendErr?.code === 'ERR_CANCELED'
    ) {
      return { success: false, aborted: true, product: null, tables: [] };
    }

    console.warn(`[Backend Product Details API] ${backendErr.message}`);
    return {
      success: false,
      error: true,
      source: 'ERROR',
      status: backendErr?.response?.status || 0,
      message:
        backendErr?.response?.data?.message ||
        'Unable to connect to the product service right now. Please try again.',
      product: null,
      tables: [],
      data: null,
    };
  }
};

// Helper to get local cart array
export const getLocalCart = () => {
  try {
    const raw = localStorage.getItem('easy_apply_cart');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

// Helper to save local cart array
export const saveLocalCart = (items) => {
  try {
    localStorage.setItem('easy_apply_cart', JSON.stringify(items));
  } catch {}
  // 'storage' only fires in OTHER tabs, so broadcast a same-tab event too
  // (the navbar cart badge and any other listeners rely on this to update live).
  window.dispatchEvent(new Event('easyapply:cart-updated'));
};

/**
 * Add an item to the shopping cart (Product object or Product ID)
 */
export const addToCart = async (productOrId, quantity = 1) => {
  let prodObj = typeof productOrId === 'object' && productOrId !== null ? { ...productOrId } : { _id: productOrId, id: productOrId };
  const productId = prodObj._id || prodObj.id || productOrId;

  // If price is missing or zero, resolve from live Product Hub Cart endpoint
  if ((!prodObj.monthlyPrice && !prodObj.price) && productId) {
    try {
      const liveItem = await getProductCartItem(productId);
      if (liveItem && (liveItem.price || liveItem.monthlyPrice)) {
        prodObj.monthlyPrice = liveItem.monthlyPrice || liveItem.price;
        prodObj.price = liveItem.price || liveItem.monthlyPrice;
        prodObj.name = liveItem.productName || liveItem.name || prodObj.name;
        prodObj.productName = liveItem.productName || liveItem.name || prodObj.productName;
      }
    } catch (e) {
      console.warn('Live cart item resolution warning:', e);
    }
  }

  // Local cart sync
  const currentItems = getLocalCart();
  const existingIdx = currentItems.findIndex(i => (i.productId || i._id || i.id) === productId);

  let updatedItems = [...currentItems];
  const itemPrice = Number(prodObj.monthlyPrice || prodObj.price || 0);
  if (existingIdx > -1) {
    updatedItems[existingIdx] = {
      ...updatedItems[existingIdx],
      quantity: updatedItems[existingIdx].quantity + quantity,
      monthlyPrice: itemPrice || updatedItems[existingIdx].monthlyPrice,
      price: itemPrice || updatedItems[existingIdx].price,
    };
  } else {
    updatedItems.push({
      productId,
      _id: productId,
      id: productId,
      productName: prodObj.name || prodObj.productName || 'SLTMobitel Package',
      name: prodObj.name || prodObj.productName || 'SLTMobitel Package',
      monthlyPrice: itemPrice,
      price: itemPrice,
      installationFee: prodObj.installationFee !== undefined ? Number(prodObj.installationFee) : 0,
      speed: prodObj.speed || 'HD TV',
      category: prodObj.category || 'PEO TV',
      popular: !!prodObj.popular,
      quantity,
      features: prodObj.features || [
        'Live TV & Digital Quality',
        '24/7 Customer Support',
      ],
    });
  }
  saveLocalCart(updatedItems);

  // Try API call — the backend resolves both ObjectIds and product codes (e.g. BB-003);
  // ids it doesn't know fall back to the local cart below.
  try {
    const response = await api.post('/cart', { productId, quantity }, getCartConfig());
    const cartPayload = response.data?.data || response.data?.cart || { items: updatedItems };
    return {
      ...response.data,
      data: cartPayload,
    };
  } catch (err) {
    console.warn('Backend cart endpoint error, fallback to local cart:', err.message);
    return { success: true, data: { items: updatedItems } };
  }
};

/**
 * Get current user cart details
 */
export const getCart = async () => {
  const localItems = getLocalCart();
  try {
    const response = await api.get('/cart', getCartConfig());
    const cartRes = response.data?.data || response.data?.cart || response.data || {};
    const apiItems = cartRes.items || [];
    
    if (apiItems.length > 0) {
      const enrichedItems = apiItems.map((apiItem) => {
        const localMatch = localItems.find(
          (li) => (li.productId || li.id || li._id) === (apiItem.productId || apiItem.id || apiItem._id)
        );
        return {
          ...apiItem,
          name: apiItem.productName || apiItem.name || localMatch?.name || 'SLTMobitel Connection',
          productName: apiItem.productName || localMatch?.productName || 'SLTMobitel Connection',
          monthlyPrice: apiItem.price !== undefined ? apiItem.price : (apiItem.monthlyPrice !== undefined ? apiItem.monthlyPrice : (localMatch?.monthlyPrice || 0)),
          price: apiItem.price !== undefined ? apiItem.price : (apiItem.monthlyPrice !== undefined ? apiItem.monthlyPrice : (localMatch?.price || 0)),
          installationFee: apiItem.installationFee !== undefined
            ? Number(apiItem.installationFee)
            : (localMatch?.installationFee !== undefined ? Number(localMatch.installationFee) : 0),
          category: apiItem.category || localMatch?.category || 'Broadband',
          speed: apiItem.speed || localMatch?.speed || '',
          features: apiItem.features || localMatch?.features || [],
        };
      });
      saveLocalCart(enrichedItems);
      return {
        ...response.data,
        data: {
          ...cartRes,
          items: enrichedItems,
        },
        cart: {
          ...cartRes,
          items: enrichedItems,
        },
      };
    }
  } catch (err) {
    console.warn('Backend getCart failed, using local cart fallback:', err.message);
  }

  return {
    success: true,
    data: {
      items: localItems,
    },
    cart: {
      items: localItems,
    },
  };
};

/**
 * Remove an item from the cart
 */
export const removeFromCart = async (productId) => {
  const localItems = getLocalCart().filter(i => (i.productId || i._id || i.id) !== productId);
  saveLocalCart(localItems);

  try {
    const response = await api.delete(`/cart/${encodeURIComponent(productId)}`, getCartConfig());
    const cartPayload = response.data?.data || response.data?.cart || { items: localItems };
    return {
      ...response.data,
      data: cartPayload,
    };
  } catch {
    return { success: true, data: { items: localItems } };
  }
};

/**
 * Fetch Left Sidebar Category Tree (Hierarchy) from backend /api/products/hierarchy
 */
export const getProductHierarchy = async () => {
  try {
    const res = await api.get('/products/hierarchy');
    return res.data?.data || res.data || [];
  } catch (err) {
    console.warn('Failed to fetch product hierarchy:', err);
    return [];
  }
};

/**
 * Fetch Product Cart item by ID from backend /api/products/cart-item/:id
 */
export const getProductCartItem = async (productId) => {
  const cleanId = String(productId || '').trim();
  if (!cleanId) return null;
  try {
    const res = await api.get(`/products/cart-item/${encodeURIComponent(cleanId)}`);
    return res.data?.data || res.data || null;
  } catch (err) {
    console.warn(`Failed to fetch cart product ${cleanId}:`, err);
    return null;
  }
};
