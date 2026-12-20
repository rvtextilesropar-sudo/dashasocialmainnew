export type LogLevel = 'info' | 'warn' | 'error';

export function logStructured(level: LogLevel, event: string, details: Record<string, unknown> = {}): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: 'dashamarg-content-factory',
    event,
    ...details,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}
