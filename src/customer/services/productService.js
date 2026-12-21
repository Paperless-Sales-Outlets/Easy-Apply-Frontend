import api from '../../shared/utils/api';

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
 * Fetch the catalogue from the backend, which lists Product Hub offerings only.
 * Errors propagate so the page can say products are unavailable instead of showing demo data.
 */
export const getProducts = async (params = {}) => {
  const response = await api.get('/products', { params });
  const rawList = response.data?.data || response.data?.products || [];
  const normalizedList = rawList.map((p) => {
    const img = p.bannerUrl || p.image || p.imageUrl || '';
    return { ...p, bannerUrl: img, image: img };
  });
  return { ...response.data, data: normalizedList, products: normalizedList };
};

/**
 * Fetch a single product by ID
 */
export const getProductById = async (id) => {
  try {
    const response = await api.get(`/products/${id}`);
    if (response.data?.data) return response.data;
  } catch {
    console.warn('Backend /products/:id unavailable.');
  }
  return { success: false, data: null };
};

/**
 * Fetch deep product specifications, fixed terms, and tables from Product Info Hub
 * (API 2: https://dpdlab1.slt.lk:703/public-api/v1/integration/products/{productId})
 */
export const getProductDetails = async (productId) => {
  if (!productId) return { success: false, message: 'Invalid product ID' };

  // Backend proxies the Product Info Hub; the hub rejects browser (CORS) requests.
  try {
    const response = await api.get(`/products/${productId}/details`);
    if (response.data && response.data.success) {
      return response.data;
    }
  } catch (backendErr) {
    console.warn(`[Backend Product Details API] ${backendErr.message}`);
  }

  // 3. Fallback Notice (Preserving reference fallback structure commented as requested)
  /*
  const FALLBACK_SPEC_REFERENCE = {
    product: {
      id: productId,
      productName: 'SLT Fibre & Entertainment Package',
      category: 'Broadband',
      monthlyPrice: 4490,
      fixedFields: [
        { name: 'Commitment Period', type: 'Fixed', value: '1 Year' },
        { name: 'Applicable Tax Rate', type: 'Fixed', value: '42.02%' },
        { name: 'Early Termination Fee', type: 'Fixed', value: '2500' },
      ],
      features: { 'High Speed Fibre': 'Symmetric 100 Mbps' },
      tables: []
    }
  };
  */

  return {
    success: false,
    source: 'NOTICE',
    message: 'Network Notice: Detailed specifications currently in design or unavailable from Product Info Hub.',
    data: null,
  };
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
      speed: prodObj.speed || '',
      category: prodObj.category || 'PEO TV',
      popular: !!prodObj.popular,
      // Backend cart rows have no image column, so the hub photo lives on the local line.
      bannerUrl: prodObj.bannerUrl || prodObj.image || '',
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
    return response.data;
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
          bannerUrl: apiItem.bannerUrl || localMatch?.bannerUrl || '',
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
    const response = await api.delete(`/cart/${productId}`, getCartConfig());
    return response.data;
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
  try {
    const res = await api.get(`/products/cart-item/${productId}`);
    return res.data?.data || res.data || null;
  } catch (err) {
    console.warn(`Failed to fetch cart product ${productId}:`, err);
    return null;
  }
};
