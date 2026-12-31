import { productBrand, productPictures, validGtin } from "./product-rules";
import { productHref } from "./storefront-navigation";
import { SITE_URL } from "./catalog-seo";

export function productIdentifiers(product: { brand: string; barcode: string }) {
  const brand = productBrand(product.brand);
  const barcode = product.barcode.trim();
  return {
    ...(brand ? { brand: { "@type": "Brand", name: brand } } : {}),
    ...(validGtin(barcode) ? { ["gtin" + barcode.length]: barcode } : {}),
  };
}

export function productStructuredData(product: {
  id: string; slug: string; name: string; description: string; brand: string; barcode: string; code: string;
  image: string; image2?: string; image3?: string; image4?: string; price: number; inStock: number;
  category: { name: string };
}) {
  const url = SITE_URL + productHref(product.slug);
  const image = productPictures(product);
  return {
    "@type": "Product", name: product.name, description: product.description || undefined,
    url, image: image.length ? image : undefined, sku: product.code || product.id,
    ...productIdentifiers(product), category: product.category.name,
    ...(Number.isFinite(product.price) && product.price > 0 ? { offers: {
      "@type": "Offer", url, priceCurrency: "RUB", price: product.price,
      availability: product.inStock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition", seller: { "@type": "Organization", name: "ТОПХИТ" },
    } } : {}),
  };
}
