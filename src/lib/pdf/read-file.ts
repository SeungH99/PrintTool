/** What was read from a chosen file. The file itself is not kept. */
export interface ReadFile<T> {
  name: string;
  file: T;
}
