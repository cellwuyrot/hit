"use client";

import { useEffect } from "react";
import { trackProductView } from "@/components/RecentlyViewed";

interface ProductViewTrackerProps {
  id: string;
  name: string;
  slug: string;
  price: number;
  image: string;
  packSize?: number | null;
}

export default function ProductViewTracker({ id, name, slug, price, image, packSize }: ProductViewTrackerProps) {
  useEffect(() => {
    trackProductView({ id, name, slug, price, image, packSize });
  }, [id, name, slug, price, image, packSize]);

  return null;
}
