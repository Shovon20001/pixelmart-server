const ApiError = require('./ApiError');
const { CATEGORIES } = require('../config/constants');

const bad = (msg) => {
  throw new ApiError(400, msg);
};

const isUrl = (s) => {
  try {
    return ['http:', 'https:'].includes(new URL(s).protocol);
  } catch {
    return false;
  }
};

const str = (v) => (typeof v === 'string' ? v.trim() : '');

function validateApplication(b = {}) {
  const storeName = str(b.storeName);
  const storeDescription = str(b.storeDescription);
  const phone = str(b.phone);
  const portfolioUrl = str(b.portfolioUrl);
  const category = str(b.category);
  const experience = str(b.experience);

  if (storeName.length < 3 || storeName.length > 60) bad('Store name must be 3-60 characters');
  if (storeDescription.length < 20 || storeDescription.length > 500)
    bad('Store description must be 20-500 characters');
  if (!/^[+0-9][0-9\s-]{7,16}$/.test(phone)) bad('A valid phone number is required');
  if (!CATEGORIES.includes(category)) bad('Please choose a valid main category');
  if (portfolioUrl && !isUrl(portfolioUrl)) bad('Portfolio link must be a valid URL');
  if (experience.length > 500) bad('Experience must be at most 500 characters');

  return { storeName, storeDescription, phone, portfolioUrl, category, experience };
}

function validateProduct(b = {}) {
  const name = str(b.name);
  const category = str(b.category);
  const shortDescription = str(b.shortDescription);
  const description = str(b.description);
  const thumbnail = str(b.thumbnail);
  const previewImages = Array.isArray(b.previewImages) ? b.previewImages.map(str).filter(Boolean) : [];
  const tags = Array.isArray(b.tags)
    ? [...new Set(b.tags.map((t) => str(t).toLowerCase()).filter(Boolean))]
    : [];
  const price = Number(b.price);
  const discountPrice =
    b.discountPrice === undefined || b.discountPrice === null || b.discountPrice === ''
      ? null
      : Number(b.discountPrice);
  const fileKey = str(b.fileKey);

  if (name.length < 3 || name.length > 100) bad('Product name must be 3-100 characters');
  if (!CATEGORIES.includes(category)) bad('Invalid category');
  if (shortDescription.length < 10 || shortDescription.length > 160)
    bad('Short description must be 10-160 characters');
  if (description.length < 30) bad('Full description must be at least 30 characters');
  if (!isUrl(thumbnail)) bad('Thumbnail must be a valid image URL');
  if (previewImages.length < 1 || previewImages.length > 6) bad('Add 1-6 preview images');
  if (!previewImages.every(isUrl)) bad('All preview images must be valid URLs');
  if (!Number.isFinite(price) || price <= 0) bad('Regular price must be greater than 0');
  if (discountPrice !== null && (!Number.isFinite(discountPrice) || discountPrice <= 0 || discountPrice >= price))
    bad('Discount price must be greater than 0 and less than the regular price');
  if (tags.length < 1 || tags.length > 10) bad('Add 1-10 tags');
  if (!fileKey) bad('Product file is required');

  return { name, category, shortDescription, description, thumbnail, previewImages, tags, price, discountPrice, fileKey };
}

module.exports = { validateApplication, validateProduct };
