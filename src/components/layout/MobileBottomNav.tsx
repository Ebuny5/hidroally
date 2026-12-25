import React from "react";
import { NavLink } from "react-router-dom";
import {
  Home,
  BarChart3,
  BookOpen,
  PlusCircle,
  History,
  CloudRainWind,
  Sparkles,
  Users,
  MessageSquare,
  Settings,
  Hand,
  MapPin,
  Heart,
  HelpCircle,
  Mail,
  Medal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

// Uniform color for all active nav items to match Home screen theme
const primaryItems = [
  {
    path: "/home",
    icon: Home,
    label: "Home",
    activeColor: "text-[color:var(--nav-icon-active)] font-bold",
    activeBg: "bg-[var(--nav-active-bg)]",
    dotColor: "bg-[var(--nav-icon)]",
  },
  {
    path: "/log-episode",
    icon: PlusCircle,
    label: "Log",
    activeColor: "text-[color:var(--nav-icon-active)] font-bold",
    activeBg: "bg-[var(--nav-active-bg)]",
    dotColor: "bg-[var(--nav-icon)]",
    isCTA: true,
  },
  {
    path: "/dashboard",
    icon: BarChart3,
    label: "Analytics",
    activeColor: "text-[color:var(--nav-icon-active)] font-bold",
    activeBg: "bg-[var(--nav-active-bg)]",
    dotColor: "bg-[var(--nav-icon)]",
  },
  {
    path: "/care-guide",
    icon: BookOpen,
    label: "Care Guide",
    activeColor: "text-[color:var(--nav-icon-active)] font-bold",
    activeBg: "bg-[var(--nav-active-bg)]",
    dotColor: "bg-[var(--nav-icon)]",
  },
];

const moreItems = [
  { path: "/climate",      icon: CloudRainWind,    label: "Climate", },
  { path: "/achievements", icon: Medal,            label: "Achievements", },
  { path: "/giftovate-band", icon: Hand,             label: "Giftovate Band", },
  { path: "/specialist-radar", icon: MapPin,       label: "Specialist", },
  { path: "/hidro-ally",     icon: Sparkles,         label: "HidroAlly", },
  { path: "/history",      icon: History,          label: "History", },
  { path: "/feedback",     icon: Heart,            label: "Feedback", },
  { path: "/faqs",         icon: HelpCircle,       label: "FAQs", },
  { path: "/contact",      icon: Mail,             label: "Contact", },
  { path: "/settings",     icon: Settings,         label: "Settings", },
];

const MobileBottomNav: React.FC = () => {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 lg:hidden safe-area-bottom bg-white/95 backdrop-blur-md border-t border-purple-100">
      {/* Top colour stripe */}
      <div className="h-0.5 bg-gradient-to-r from-violet-400 via-pink-400 to-amber-400" />

      <div className="bg-white/95 backdrop-blur-md shadow-lg shadow-purple-100/50">
        <div className="grid grid-cols-5 items-center h-16 px-1">

          {primaryItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className="flex flex-col items-center justify-center h-full w-full min-w-0"
            >
              {({ isActive }) => (
                <div className="flex flex-col items-center justify-center">
                  <div className={cn(
                    "w-11 h-9 rounded-xl flex items-center justify-center transition-colors",
                    isActive
                      ? `${item.activeBg} shadow-sm`
                      : "hover:bg-[var(--nav-active-bg)]"
                  )}>
                    <item.icon className={cn(
                      "transition-colors translate-y-[1px]",
                      item.path === "/log-episode" ? "h-[25px] w-[25px]" : "h-6 w-6",
                      isActive ? `${item.activeColor} stroke-[2.5]` : "text-[color:var(--nav-icon)] stroke-[2]"
                    )} />
                  </div>
                  <span className={cn(
                    "mt-1 text-[10px] leading-none font-semibold transition-colors whitespace-nowrap text-[color:var(--nav-label)]",
                    isActive && "font-bold"
                  )}>
                    {item.label}
                  </span>
                  <span className={cn(
                    "mt-1 h-1 w-1 rounded-full transition-opacity",
                    item.dotColor,
                    isActive ? "opacity-100" : "opacity-0"
                  )} />
                </div>
              )}
            </NavLink>
          ))}

          {/* More sheet */}
          <Sheet>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="More navigation options"
                className="flex flex-col items-center justify-center h-full w-full min-w-0 focus:outline-none"
              >
                <div className="flex flex-col items-center justify-center">
                  <div className="w-10 h-9 rounded-xl flex items-center justify-center hover:bg-[var(--nav-active-bg)] transition-colors">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="h-[22px] w-[22px] text-[color:var(--nav-icon)]"
                    >
                      <line x1="3" y1="4.5" x2="21" y2="4.5" />
                      <line x1="3" y1="9.5" x2="21" y2="9.5" />
                      <line x1="3" y1="14.5" x2="21" y2="14.5" />
                      <line x1="3" y1="19.5" x2="21" y2="19.5" />
                    </svg>
                  </div>
                  <span className="mt-1 text-[10px] leading-none font-semibold whitespace-nowrap text-[color:var(--nav-label)]">
                    More
                  </span>
                  <span className="mt-1 h-1 w-1 rounded-full opacity-0" aria-hidden="true" />
                </div>
              </button>
            </SheetTrigger>
            <SheetContent side="bottom" className="rounded-t-3xl pb-8 border-0 shadow-2xl">
              {/* Handle */}
              <div className="w-10 h-1 rounded-full bg-gray-200 mx-auto mb-6 mt-1" />

              {/* Sheet header */}
              <div className="px-2 mb-4">
                <h3 className="font-black text-gray-800 text-lg">More</h3>
                <div className="h-0.5 mt-1 bg-gradient-to-r from-violet-400 via-pink-400 to-amber-400 rounded-full" />
              </div>

              <div className="grid grid-cols-3 gap-3 px-2">
                {moreItems.map((item) => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    className={({ isActive }) =>
                      cn(
                        "flex flex-col items-center justify-center gap-2 p-4 rounded-2xl text-xs font-semibold transition-all",
                        "text-[color:var(--nav-label)]",
                        isActive
                          ? "bg-[var(--nav-active-bg)] font-bold shadow-sm"
                          : "bg-gray-50 hover:bg-[var(--nav-active-bg)]"
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <item.icon className={cn("h-6 w-6", isActive ? "text-[color:var(--nav-icon-active)] stroke-[2.5]" : "text-[color:var(--nav-icon)]")} />
                        <span>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </SheetContent>
          </Sheet>

        </div>
      </div>
    </nav>
  );
};

export default MobileBottomNav;
