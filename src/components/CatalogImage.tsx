import {useEffect, useState} from 'react';
import {Shirt} from 'lucide-react';

interface CatalogImageProps {
  src: string;
  alt: string;
  category?: 'clothing';
  className?: string;
  fallbackTitle?: string;
}

export function CatalogImage({
  src,
  alt,
  className = '',
  fallbackTitle,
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
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
