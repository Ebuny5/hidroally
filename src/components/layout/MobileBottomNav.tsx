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
  Menu,
  Users,
  MessageSquare,
  Settings,
  Hand,
  MapPin,
  Heart,
  HelpCircle,
  Mail,
  ClipboardList,
  Medal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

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
    path: "/insights",
    icon: BookOpen,
    label: "Care Guide",
    activeColor: "text-[color:var(--nav-icon-active)] font-bold",
    activeBg: "bg-[var(--nav-active-bg)]",
    dotColor: "bg-[var(--nav-icon)]",
  },
];

const moreItems = [
  { path: "/climate",      icon: CloudRainWind,    label: "Climate",    color: "text-cyan-600",    bg: "bg-cyan-50"    },
  { path: "/achievements", icon: Medal,            label: "Achievements",color: "text-amber-600",  bg: "bg-amber-50"   },
  { path: "/palm-scanner", icon: Hand,             label: "Giftovate Band",    color: "text-cyan-600",    bg: "bg-cyan-50"    },
  { path: "/specialist-radar", icon: MapPin,       label: "Specialist", color: "text-teal-600",    bg: "bg-teal-50"    },
  { path: "/hidro-ally",     icon: Sparkles,         label: "HidroAlly",  color: "text-amber-600",   bg: "bg-amber-50"   },
  { path: "/history",      icon: History,          label: "History",    color: "text-violet-600",  bg: "bg-violet-50"  },
  { path: "/survey",       icon: ClipboardList,    label: "Survey",     color: "text-violet-600",  bg: "bg-violet-50"  },
  { path: "/feedback",     icon: Heart,            label: "Feedback",   color: "text-blue-600",    bg: "bg-blue-50"    },
  { path: "/faqs",         icon: HelpCircle,       label: "FAQs",       color: "text-rose-600",    bg: "bg-rose-50"    },
  { path: "/contact",      icon: Mail,             label: "Contact",    color: "text-violet-600",  bg: "bg-violet-50"  },
  { path: "/settings",     icon: Settings,         label: "Settings",   color: "text-gray-600",    bg: "bg-gray-50"    },
];

const MobileBottomNav: React.FC = () => {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 lg:hidden safe-area-bottom bg-white/95 backdrop-blur-md border-t border-purple-100">
      {/* Top colour stripe */}
      <div className="h-0.5 bg-gradient-to-r from-violet-400 via-pink-400 to-amber-400" />

      <div className="bg-white/95 backdrop-blur-md shadow-lg shadow-purple-100/50">
        <div className="flex items-center justify-around h-16 px-2">

          {primaryItems.map((item) => {
            // Log button aligned inline with navbar
            if (item.isCTA) {
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className="flex flex-col items-center justify-center min-w-14 min-h-14"
                >
                  {({ isActive }) => (
                    <div className="flex flex-col items-center gap-0.5">
                      <div className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center transition-all",
                        isActive
                          ? "bg-[var(--nav-active-bg)] text-[color:var(--nav-icon-active)] scale-105 shadow-sm"
                          : "text-[color:var(--nav-icon)] active:scale-95"
                      )}>
                        <item.icon className={cn("h-5 w-5", isActive ? "stroke-[2.5]" : "stroke-[2]")} />
                      </div>
                      <span className={cn(
                        "text-[10px] font-semibold transition-colors text-[color:var(--nav-label)]",
                        isActive && "font-bold"
                      )}>
                        {item.label}
                      </span>
                      {isActive && (
                        <div className="w-1 h-1 rounded-full bg-[var(--nav-icon)]" />
                      )}
                    </div>
                  )}
                </NavLink>
              );
            }

            return (
              <NavLink
                key={item.path}
                to={item.path}
                className="flex flex-col items-center justify-center min-w-14 min-h-14"
              >
                {({ isActive }) => (
                  <div className="flex flex-col items-center gap-0.5">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center transition-all",
                      isActive ? `${item.activeBg} scale-105` : "hover:bg-[var(--nav-active-bg)]"
                    )}>
                      <item.icon className={cn(
                        "h-5 w-5 transition-colors",
                        isActive ? `${item.activeColor} stroke-[2.5]` : "text-[color:var(--nav-icon)] stroke-[2]"
                      )} />
                    </div>
                    <span className={cn(
                      "text-[10px] font-semibold transition-colors tracking-normal text-[color:var(--nav-label)]",
                      isActive && "font-bold"
                    )}>
                      {item.label}
                    </span>
                    {/* Active dot indicator */}
                    {isActive && (
                      <div className={cn("w-1 h-1 rounded-full", item.dotColor)} />
                    )}
                  </div>
                )}
              </NavLink>
            );
          })}

          {/* More sheet */}
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" className="h-auto p-0 flex flex-col items-center justify-center min-w-14 min-h-14">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-[var(--nav-active-bg)]">
                  <Menu className="h-5 w-5 text-[color:var(--nav-icon)]" />
                </div>
                <span className="text-[10px] font-semibold text-[color:var(--nav-label)]">More</span>
              </Button>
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
                        isActive
                          ? `${item.bg} ${item.color} shadow-sm`
                          : "bg-gray-50 text-gray-500 hover:bg-gray-100"
                      )
                    }
                  >
                    <item.icon className="h-6 w-6" />
                    <span>{item.label}</span>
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
