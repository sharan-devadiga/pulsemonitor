import { useCallback, useEffect, useRef, useState } from "react";

export const useRequest = (fetcher, key = "", { intervalMs = 0 } = {}) => {
  const [state, setState] = useState({ key: null, data: null, error: null, refreshing: false });
  const fetcherRef = useRef(fetcher);
  const counter = useRef(0);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const load = useCallback(async (loadKey) => {
    const id = ++counter.current;
    try {
      const data = await fetcherRef.current();
      if (id === counter.current) setState({ key: loadKey, data, error: null, refreshing: false });
    } catch (error) {
      if (id === counter.current) setState({ key: loadKey, data: null, error, refreshing: false });
    }
  }, []);

  useEffect(() => {
    load(key);
    if (!intervalMs) return undefined;
    const timer = setInterval(() => {
      if (!document.hidden) load(key);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [load, key, intervalMs]);

  const reload = useCallback(() => {
    setState((current) => ({ ...current, error: null, refreshing: true }));
    return load(key);
  }, [load, key]);

  const current = state.key === key;
  return { data: state.data, error: current ? state.error : null, loading: !current || state.refreshing, reload };
};
