/** Reject promptly even when terminating an OCR worker leaves its job unresolved. */
export function abortable<T>(job: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const cancel = () => reject(new DOMException('Importação cancelada.', 'AbortError'));
    signal.addEventListener('abort', cancel, { once: true });
    job.then(resolve, reject).finally(() => signal.removeEventListener('abort', cancel));
    if (signal.aborted) cancel();
  });
}
