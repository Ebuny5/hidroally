import React from "react";
import { NavLink } from "react-router-dom";
import {
  Home,
  BarChart3,
  PlusCircle,
  History,
  BookOpen,
  Hand,
  CloudRainWind,
  Users,
  MessageSquare,
  Settings,
  Sparkles,
  MapPin,
  Heart,
  HelpCircle,
  Mail,
  Medal,
} from "lucide-react";
import { cn } from "@/lib/utils";

const menuItems = [
  {
    path: "/home",
    icon: Home,
    label: "Home",
  },
  {
    path: "/log-episode",
    icon: PlusCircle,
    label: "Log Episode",
  },
  {
    path: "/dashboard",
    icon: BarChart3,
    label: "Analytics",
  },
  {
    path: "/care-guide",
    icon: BookOpen,
    label: "Care Guide",
  },
  {
    path: "/history",
    icon: History,
    label: "History",
  },
  {
    path: "/achievements",
    icon: Medal,
    label: "Achievements",
  },
  {
    path: "/climate",
    icon: CloudRainWind,
    label: "Climate Alert",
  },
  {
    path: "/giftovate-band",
    icon: Hand,
    label: "Giftovate Band",
  },
  {
    path: "/specialist-radar",
    icon: MapPin,
    label: "Specialist Radar",
  },
  {
    path: "/hidro-ally",
    icon: Sparkles,
    label: "HidroAlly",
  },
  {
    path: "/feedback",
    icon: Heart,
    label: "Feedback",
  },
  {
    path: "/faqs",
    icon: HelpCircle,
    label: "FAQs",
  },
  {
    path: "/contact",
    icon: Mail,
    label: "Contact",
  },
  {
    path: "/settings",
    icon: Settings,
    label: "Settings",
  },
];

const Sidebar: React.FC = () => {
  return (
    <aside className="w-64 flex flex-col bg-white border-r border-purple-100 shadow-sm">

      {/* ── Nav items ─────────────────────────────────────────────────── */}
      <nav className="flex-1 p-3 overflow-y-auto">
        <ul className="space-y-1">
          {menuItems.map((item) => (
            <li key={item.path}>
              <NavLink
                to={item.path}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all group",
                    "text-[color:var(--nav-label)]",
                    isActive
                      ? "bg-[var(--nav-active-bg)] font-bold"
                      : "hover:bg-[var(--nav-active-bg)]"
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Icon container */}
                    <div className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center transition-all shrink-0",
                      isActive
                        ? "bg-[var(--nav-icon)] shadow-sm"
                        : "bg-[var(--nav-active-bg)] group-hover:scale-105"
                    )}>
                      <item.icon className={cn(
                        "h-4 w-4",
                        isActive ? "text-white" : "text-[color:var(--nav-icon)]"
                      )} />
                    </div>

                    <span className="truncate">{item.label}</span>

                    {/* Active indicator bar */}
                    {isActive && (
                      <div className="ml-auto w-1.5 h-5 rounded-full bg-[var(--nav-icon)]" />
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* ── Footer stripe ─────────────────────────────────────────────── */}
      <div className="h-0.5 bg-gradient-to-r from-violet-400 via-pink-400 to-amber-400" />
      <div className="p-4">
        <div className="rounded-xl bg-gradient-to-br from-violet-50 to-pink-50 border border-purple-100 p-3 flex flex-col items-center text-center gap-1">
          <div className="flex items-center justify-center gap-1.5">
            <img
              src="/sweatsmart-logo.png"
              alt="HidroAlly"
              className="w-5 h-5 rounded-md object-cover shrink-0 shadow-sm"
            />
            <p className="text-xs font-bold text-purple-700">HidroAlly Hyperhidrosis Companion</p>
          </div>
          <p className="text-[10px] text-gray-500">Track · Understand · Manage</p>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
