import {useEffect, useState} from 'react';
import {Shirt} from 'lucide-react';
import {optimizeCloudinaryImageUrl} from '../utils/imageUtils';

interface CatalogImageProps {
  src: string;
  alt: string;
  category?: 'clothing';
  className?: string;
  fallbackTitle?: string;
  loading?: 'lazy' | 'eager';
  maxWidth?: number;
}

export function CatalogImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  loading = 'lazy',
  maxWidth = 720,
}: CatalogImageProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F3F4F6] text-[#6B7280] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Shirt className="w-7 h-7 text-[#1A1A1A]/35 mb-2" strokeWidth={1.5} />
        <span className="text-xs font-medium text-[#6B7280] line-clamp-2 max-w-[180px]">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={optimizeCloudinaryImageUrl(src, maxWidth)}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
