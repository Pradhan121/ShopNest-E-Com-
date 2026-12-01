import { Box } from "@mui/material";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import DotLoader from "./DotLoader";

export default function RouteTransitionLoader({ children }) {
  const location = useLocation();
  const [isLoading, setIsLoading] = useState(true);

  // Skip loader for Login and Register pages
  const noLoaderRoutes = ["/homePage", "/", "/register"];
  const shouldShowLoader = !noLoaderRoutes.includes(location.pathname);

  useEffect(() => {
    if (!shouldShowLoader) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    const timer = window.setTimeout(() => {
      setIsLoading(false);
    }, 2200);

    return () => window.clearTimeout(timer);
  }, [location.pathname, shouldShowLoader]);

  return (
    <>
      {isLoading && shouldShowLoader ? (
        <Box
          sx={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(2, 6, 23, 0.82)",
            backdropFilter: "blur(6px)",
          }}
        >
          <DotLoader label="Loading" size={10} color="#60A5FA" />
        </Box>
      ) : null}

      {children}
    </>
  );
}
