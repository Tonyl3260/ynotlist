// CSV files are imported as their text (the "*.csv" rule in next.config.ts).
declare module "*.csv" {
  const text: string;
  export default text;
}
