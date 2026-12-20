import { BrowserRouter, Route, Routes } from "react-router-dom";
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";

const routerBase = import.meta.env.BASE_URL.replace(/\/+$/, "") || "/";

const App = () => (
  <BrowserRouter basename={routerBase}>
    <Routes>
      <Route path="/" element={<Index lang="en" />} />
      <Route path="/en" element={<Index lang="en" />} />
      <Route path="/ru" element={<Index lang="ru" />} />
      {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  </BrowserRouter>
);

export default App;
