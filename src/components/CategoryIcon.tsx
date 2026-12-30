import { useState } from 'react';
import {
  Projector,
  Zap,
  Armchair,
  Droplets,
  Wifi,
  Bath,
  Fan,
  ShieldAlert,
} from 'lucide-react';
import type { IssueCategory, MaintenanceStaff } from '../types';
import { CATEGORY_META } from '../data/campusData';

export function CategoryIcon({
  category,
  className = 'w-4 h-4',
}: {
  category: IssueCategory;
  className?: string;
}) {
  switch (category) {
    case 'projector_av':
      return <Projector className={className} />;
    case 'electrical':
      return <Zap className={className} />;
    case 'furniture':
      return <Armchair className={className} />;
    case 'plumbing':
      return <Droplets className={className} />;
    case 'wifi_network':
      return <Wifi className={className} />;
    case 'washroom':
      return <Bath className={className} />;
    case 'hvac_lighting':
      return <Fan className={className} />;
    case 'safety_other':
    default:
      return <ShieldAlert className={className} />;
  }
}

export function CategoryIconTile({
  category,
  size = 'md',
}: {
  category: IssueCategory;
  size?: 'sm' | 'md' | 'lg';
}) {
  const meta = CATEGORY_META[category];
  const dims = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const iconSize = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4';

  return (
    <div
      className={`${dims} rounded-lg flex items-center justify-center shrink-0`}
      style={{ backgroundColor: meta.bgTint, color: meta.color }}
      aria-hidden="true"
    >
      <CategoryIcon category={category} className={iconSize} />
    </div>
  );
}

export function StaffAvatar({
  staff,
  size = 'md',
}: {
  staff: MaintenanceStaff;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgError, setImgError] = useState(false);
  const dims = size === 'sm' ? 'w-7 h-7 text-[11px]' : size === 'lg' ? 'w-11 h-11 text-sm' : 'w-9 h-9 text-xs';

  if (staff.avatarUrl && !imgError) {
    return (
      <img
        src={staff.avatarUrl}
        alt={staff.name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${dims} rounded-full object-cover object-top shrink-0 border border-slate-200`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-full bg-slate-900 text-white font-semibold flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      {staff.initials}
    </div>
  );
}
