import {
  Banknote,
  Bus,
  GraduationCap,
  HeartPulse,
  Home,
  PawPrint,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Ticket,
  Utensils,
  Zap,
} from 'lucide-react';
import { CATEGORY_META, ExpenseCategory } from '../data/budgetData';

interface CategoryIconProps {
  category?: ExpenseCategory;
  type?: 'expense' | 'income';
  size?: 'sm' | 'md' | 'lg';
}

export function CategoryIcon({
  category = 'Alimentación',
  type = 'expense',
  size = 'md',
}: CategoryIconProps) {
  const boxSize =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : size === 'lg'
        ? 'h-12 w-12 rounded-xl'
        : 'h-9 w-9 rounded-lg';
  const iconSize =
    size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-[18px] w-[18px]';

  if (type === 'income') {
    return (
      <div
        className={`${boxSize} flex shrink-0 items-center justify-center bg-emerald-500/15 text-emerald-600 dark:text-emerald-400`}
        aria-hidden="true"
      >
        <Banknote className={iconSize} strokeWidth={2} />
      </div>
    );
  }

  const meta = CATEGORY_META[category] ?? CATEGORY_META['Alimentación'];

  const Icon = (() => {
    switch (category) {
      case 'Alimentación':
        return Utensils;
      case 'Mercado y despensa':
        return ShoppingCart;
      case 'Aseo y limpieza del hogar':
        return Sparkles;
      case 'Servicios públicos':
        return Zap;
      case 'Hogar y mantenimiento':
        return Home;
      case 'Salud y farmacia':
        return HeartPulse;
      case 'Educación e hijos':
        return GraduationCap;
      case 'Mascotas':
        return PawPrint;
      case 'Transporte':
        return Bus;
      case 'Ropa y compras personales':
        return ShoppingBag;
      case 'Entretenimiento y ocio':
        return Ticket;
      default:
        return Utensils;
    }
  })();

  return (
    <div
      className={`${boxSize} ${meta.iconBg} ${meta.iconColor} flex shrink-0 items-center justify-center`}
      aria-hidden="true"
    >
      <Icon className={iconSize} strokeWidth={2} />
    </div>
  );
}
