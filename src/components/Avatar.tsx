import { useState } from 'react';
import { getInitials, STATUS_META } from '../lib/constants';
import type { UserStatus } from '../types/app';

interface AvatarProps {
  name: string;
  color: string;
  photoURL?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  status?: UserStatus;
  showStatus?: boolean;
  borderColor?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-10 w-10 text-sm',
  xl: 'h-16 w-16 text-xl',
};

const DOT_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-2.5 w-2.5 -bottom-0.5 -right-0.5 border',
  sm: 'h-3 w-3 -bottom-0.5 -right-0.5 border-2',
  md: 'h-3 w-3 -bottom-0.5 -right-0.5 border-2',
  lg: 'h-3.5 w-3.5 -bottom-0.5 -right-0.5 border-2',
  xl: 'h-4 w-4 bottom-0 right-0 border-[3px]',
};

export function Avatar({
  name,
  color,
  photoURL,
  size = 'md',
  status,
  showStatus = false,
  borderColor = '#181519',
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="relative inline-flex shrink-0 select-none">
      {photoURL && !imgFailed ? (
        <img
          src={photoURL}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover`}
        />
      ) : (
        <div
          className={`${SIZE_CLASSES[size]} flex items-center justify-center rounded-full font-display font-bold text-white`}
          style={{ backgroundColor: color || '#dc2626' }}
          aria-label={name}
        >
          {getInitials(name)}
        </div>
      )}
      {showStatus && status && (
        <span
          className={`${DOT_CLASSES[size]} absolute rounded-full`}
          style={{
            backgroundColor: STATUS_META[status].dotColor,
            borderColor,
          }}
          title={STATUS_META[status].label}
        />
      )}
    </div>
  );
}
