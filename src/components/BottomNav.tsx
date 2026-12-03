import { NavLink, useLocation } from 'react-router';
import { Home, CalendarDays, Dumbbell, History, ChartLine } from 'lucide-react';
import { S } from '../i18n';
import './BottomNav.css';

const links = [
  { to: '/',           label: S.settings.nav.start,      Icon: Home,        end: true  },
  { to: '/plany',      label: S.settings.nav.plans,      Icon: CalendarDays, end: false },
  { to: '/cwiczenia',  label: S.settings.nav.exercises,  Icon: Dumbbell,    end: false },
  { to: '/historia',   label: S.settings.nav.history,   Icon: History,     end: false },
  { to: '/statystyki', label: S.settings.nav.stats, Icon: ChartLine,   end: false },
];

export default function BottomNav() {
  const { pathname } = useLocation();
  // The live workout and its summary are full-screen.
  if (pathname.startsWith('/trening')) return null;
  return (
    <nav className="bottom-nav" aria-label={S.settings.nav.ariaLabel}>
      {links.map(({ to, label, Icon, end }) => (
        <NavLink key={to} to={to} end={end} className="bottom-nav__link">
          <span className="bottom-nav__icon">
            <Icon size={22} aria-hidden="true" />
          </span>
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
