import { useState, useEffect, createContext, useContext } from 'react';

// 1. Create a Context to share the current hash path across components
const RouterContext = createContext({ currentPath: '/' });

function HashRouter({ children }) {
  // Helper to parse the path after the '#' symbol (defaulting to '/')
  const getHashPath = () => window.location.hash.replace('#', '') || '/';
  
  const [currentPath, setCurrentPath] = useState(getHashPath);

  useEffect(() => {
    const handleHashChange = () => {
      setCurrentPath(getHashPath());
    };

    // Listen for native URL hash changes
    window.addEventListener('hashchange', handleHashChange);
    
    // Clean up event listener on component unmount
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  return (
    <RouterContext.Provider value={{ currentPath }}>
      {children}
    </RouterContext.Provider>
  );
}

// 2. Component to conditionally render children based on the active path
function Route({ path, element }) {
  const { currentPath } = useContext(RouterContext);
  return currentPath === path ? element : null;
}

// 3. Navigation Link component that updates the browser hash location
function Link({ to, children, ...props }) {
  return (
    <a href={`#${to}`} {...props}>{children}</a>
  );
}

export { HashRouter, Route, Link };
