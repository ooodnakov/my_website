import { useLocation } from "wouter";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";

function Router() {
  const [location] = useLocation();
  const normalized = location.replace(/\/+$/, "") || "/";

  if (normalized === "/" || normalized === "/en" || normalized === "/ru") {
    return <Home lang={normalized === "/ru" ? "ru" : "en"} />;
  }

  return <NotFound />;
}

function App() {
  return (
    <TooltipProvider>
      <Toaster />
      <Router />
    </TooltipProvider>
  );
}

export default App;
