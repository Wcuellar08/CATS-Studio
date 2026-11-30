import { useCallback, useEffect, useState } from 'react';
import { subscribe } from './db';

/** Carga datos asíncronos y se recarga cuando cambia la base de datos. */
export function useData<T>(loader: () => Promise<T>, initial: T): [T, boolean, () => void] {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(loader, []);

  const reload = useCallback(() => {
    load().then((d) => {
      setData(d);
      setLoading(false);
    });
  }, [load]);

  useEffect(() => {
    reload();
    return subscribe(reload);
  }, [reload]);

  return [data, loading, reload];
}
