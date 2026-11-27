declare module "plotly.js-dist-min" {
  namespace Plotly {
    type Data = Record<string, unknown>;
    type Layout = Record<string, unknown>;
    interface Config {
      responsive?: boolean;
      displaylogo?: boolean;
      modeBarButtonsToRemove?: string[];
      [key: string]: unknown;
    }
    function react(
      root: HTMLElement,
      data: Data[],
      layout?: Partial<Layout>,
      config?: Config
    ): Promise<HTMLElement>;
    function purge(root: HTMLElement): void;
    namespace Plots {
      function resize(root: HTMLElement): void;
    }
  }
  export default Plotly;
}
