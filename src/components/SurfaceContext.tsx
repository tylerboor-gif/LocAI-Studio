import { createContext, useContext } from 'react';
export const SurfaceContext = createContext({ key: '', active: false });
export const useSurface = () => useContext(SurfaceContext);
export const GenerationLoaderContext = createContext(false);
