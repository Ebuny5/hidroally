import QuickActions from "@/components/dashboard/QuickActions";
import { Capacitor } from "@capacitor/core";
import AppLayout from "@/components/layout/AppLayout";
import { PermissionGuidanceModal } from "@/components/notifications/PermissionGuidanceModal";

const Home = () => {
  return (
    <AppLayout>
      {!Capacitor.isNativePlatform() && <PermissionGuidanceModal />}
      <QuickActions />
    </AppLayout>
  );
};

export default Home;

