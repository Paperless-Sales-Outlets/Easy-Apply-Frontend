// src/utils/productHubAdapter.js

/** Maps a Product Hub template entry to the product-card shape used by the catalogue. */
export function mapHubTemplateToProductCard(entry, parentCategory = null) {
  const t = entry.template || entry || {};
  const fieldValues = t.fieldValues || t.effectiveFieldValues || {};
  const fields = entry.fields || [];
  const path = t.path || [];

  // 1. Resolve Image URL (checking both uppercase "Image" and lowercase "image")
  const imgObj = fieldValues.Image || fieldValues.image;
  let bannerUrl = imgObj?.url || t.image || '';

  // 2. Resolve Category from path hierarchy or parent context
  const rootCategory = path[0]?.name || parentCategory || t.category || '';
  let normalizedCategory = 'Fibre Broadband';

  const contextStr = `${rootCategory} ${t.name || ''}`.toLowerCase();
  if (contextStr.includes('peo') || contextStr.includes('tv')) {
    normalizedCategory = 'PEO TV';
  } else if (contextStr.includes('megaline') || contextStr.includes('voice') || contextStr.includes('phone')) {
    normalizedCategory = 'Voice';
  } else if (contextStr.includes('lte') || contextStr.includes('4g')) {
    normalizedCategory = 'LTE Home';
  } else if (contextStr.includes('broad band') || contextStr.includes('broadband') || contextStr.includes('fibre') || contextStr.includes('fiber')) {
    normalizedCategory = 'Fibre Broadband';
  } else if (rootCategory) {
    normalizedCategory = rootCategory;
  }

  // Set default category image fallback if missing
  if (!bannerUrl) {
    if (normalizedCategory === 'PEO TV') bannerUrl = 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=800&auto=format&fit=crop&q=80';
    else if (normalizedCategory === 'Voice') bannerUrl = 'https://images.unsplash.com/photo-1534536281715-e28d76689b4d?w=800&auto=format&fit=crop&q=80';
    else bannerUrl = 'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=800&auto=format&fit=crop&q=80';
  }

  // 3. Extract dynamic specifications for card bullet points
  const features = [];

  // Pull from fieldValues
  if (fieldValues['FUP Limit']) features.push(`FUP: ${fieldValues['FUP Limit']}`);
  if (fieldValues['Bandwidth (Download/Upload)']) features.push(`Speed: ${fieldValues['Bandwidth (Download/Upload)']}`);
  if (fieldValues['Number Of Channels']) features.push(`${fieldValues['Number Of Channels']} TV Channels`);
  if (fieldValues['Voice Offering']) features.push(`Voice: ${fieldValues['Voice Offering']}`);

  // Pull from fixed fields
  fields.forEach((f) => {
    if (f.value && f.value !== 'N/A') {
      if (f.name === 'Commitment Period') features.push(`Contract: ${f.value}`);
      if (f.name === 'FUP Policy' && f.value === 'Yes') features.push('Fair Usage Policy Applies');
      if (f.name === 'TSTV' && f.value === 'Free') features.push('Free Time-Shifted TV');
      if (f.name === 'Support Contact') features.push(`24/7 Support: ${f.value}`);
    }
  });

  if (t.description && t.description.trim()) {
    features.push(t.description.trim());
  }

  // Fallback if no specific features were set
  if (features.length === 0) {
    if (normalizedCategory === 'PEO TV') {
      features.push('Live HD Channels', '7-Day Catch-up TV', 'Rewind & Pause Live TV');
    } else if (normalizedCategory === 'Voice') {
      features.push('Unlimited SLT Calls', 'Crystal Clear Audio', 'Caller ID Included');
    } else {
      features.push('High-speed Fibre Connectivity', 'Unlimited Anytime Data', '24/7 SLT Support');
    }
  }

  // 4. Resolve Price & Speed
  const price = Number(t.price) || Number(fieldValues['Monthly Rental']) || Number(fieldValues['Package Monthly Rental']) || 0;
  const speed = fieldValues['Bandwidth (Download/Upload)'] || (t.name?.match(/\d+mbps/i) ? t.name.match(/\d+mbps/i)[0] : (normalizedCategory === 'PEO TV' ? 'HD TV' : normalizedCategory === 'Voice' ? 'Voice' : 'Standard'));

  return {
    id: t._id || t.id,
    _id: t._id || t.id,
    productId: t._id || t.id,
    name: t.name,
    productName: t.name,
    monthlyPrice: price,
    price: price,
    installationFee: 2500, // Standard default for SLT bundles
    speed: speed,
    category: normalizedCategory,
    popular: Boolean(t.name?.toLowerCase().includes('unlimited') || t.name?.toLowerCase().includes('gold') || price > 3500),
    features: [...new Set(features)].slice(0, 4), // Top 4 bullet points for the card layout
    bannerUrl: bannerUrl,
    rawTemplate: t,
  };
}

/**
 * Recursively flattens hierarchical tree structures into a flat list of product cards.
 */
export function flattenHubHierarchyToProducts(nodes, parentCategory = null) {
  if (!Array.isArray(nodes) || nodes.length === 0) return [];
  const results = [];

  for (const node of nodes) {
    const nodeName = node.name || 'SLT Package';
    const currentCategory = parentCategory || nodeName;
    const hasChildren = Array.isArray(node.children) && node.children.length > 0;
    const hasValidPrice = node.price !== null && node.price !== undefined && node.price !== '' && Number(node.price) > 0;

    if (hasChildren) {
      // Recurse into children
      results.push(...flattenHubHierarchyToProducts(node.children, currentCategory));

      // If parent node also has a standalone price, include it
      if (hasValidPrice) {
        results.push(mapHubTemplateToProductCard(node, currentCategory));
      }
    } else {
      // Leaf product node
      results.push(mapHubTemplateToProductCard(node, currentCategory));
    }
  }

  return results;
}

/**
 * Normalizes live Product Info Hub Single Product Details API payload
 * (from /public-api/v1/integration/products/{productId}), optionally merging
 * verified card metadata from the catalog listing without fabricating values.
 */
export function normalizeProductDetail(data, fallbackProduct = null) {
  if (!data && !fallbackProduct) return null;
  const p = data?.product || data || {};
  const base = fallbackProduct || {};
  const tables = Array.isArray(data?.tables) ? data.tables : [];

  const fixedFields = Array.isArray(p.fixedFields)
    ? p.fixedFields.filter((f) => f && f.name && f.value !== undefined && f.value !== null && String(f.value).trim() !== '')
    : [];

  const featuresObj =
    p.features && typeof p.features === 'object' && !Array.isArray(p.features)
      ? p.features
      : {};

  const featureHighlights = [];
  if (Array.isArray(p.features)) {
    p.features.forEach((f) => {
      if (f) featureHighlights.push(String(f));
    });
  } else {
    Object.entries(featuresObj).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        featureHighlights.push(`${key}: ${value}`);
      }
    });
  }
  if (Array.isArray(base.features)) {
    base.features.forEach((f) => {
      if (f) featureHighlights.push(String(f));
    });
  }

  const rawPrice =
    p.monthlyPrice !== undefined && p.monthlyPrice !== null && Number(p.monthlyPrice) > 0
      ? Number(p.monthlyPrice)
      : p.price !== undefined && p.price !== null && Number(p.price) > 0
        ? Number(p.price)
        : base.monthlyPrice !== undefined && base.monthlyPrice !== null
          ? Number(base.monthlyPrice) || 0
          : Number(base.price) || 0;

  const rawInstall =
    p.installationFee !== undefined && p.installationFee !== null
      ? Number(p.installationFee) || 0
      : base.installationFee !== undefined && base.installationFee !== null
        ? Number(base.installationFee) || 0
        : 0;

  const commitment = fixedFields.find((f) => f.name?.toLowerCase().includes('commitment'))?.value || null;
  const taxRate = fixedFields.find((f) => f.name?.toLowerCase().includes('tax'))?.value || null;
  const terminationFee = fixedFields.find((f) => f.name?.toLowerCase().includes('termination'))?.value || null;
  const downgradeFee = fixedFields.find((f) => f.name?.toLowerCase().includes('downgrade'))?.value || null;

  const category = p.category || base.category || 'Broadband';
  const image = p.image || p.bannerUrl || p.imageUrl || base.bannerUrl || base.image || '';

  return {
    id: p.id || p._id || base.id || base._id || base.productId || '',
    _id: p._id || p.id || base._id || base.id || '',
    productId: p.productId || p.id || base.productId || base._id || base.id || '',
    productCode: p.productCode || base.productCode || '',
    productName: p.productName || p.name || base.name || base.productName || 'SLTMobitel Package',
    name: p.productName || p.name || base.name || base.productName || 'SLTMobitel Package',
    category,
    categoryPath:
      Array.isArray(p.categoryPath) && p.categoryPath.length > 0
        ? p.categoryPath
        : Array.isArray(base.categoryPath) && base.categoryPath.length > 0
          ? base.categoryPath
          : [category],
    description: p.description || base.description || '',
    price: rawPrice,
    monthlyPrice: rawPrice,
    installationFee: rawInstall,
    speed: p.speed || base.speed || '',
    popular: Boolean(p.popular ?? base.popular),
    fixedFields,
    features: featuresObj,
    featureHighlights: [...new Set(featureHighlights)],
    image,
    bannerUrl: image,
    productStatus: p.productStatus || base.status || 'Active',
    version: p.version || '',
    lastUpdate: p.lastUpdate || '',
    tables,
    terms: {
      commitment,
      taxRate,
      terminationFee,
      downgradeFee,
    },
  };
}

