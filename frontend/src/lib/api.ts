const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "development" ? "http://localhost:8000" : "")
).replace(/\/+$/, "");

export type RiskMethod = "gbm" | "bootstrap" | "both";
export type RiskLabel = "Low" | "Moderate" | "High" | "Extreme";
export type ConfidenceLabel = "High" | "Medium" | "Low";
export type StressScenario = "covid_2020" | "gfc_2008" | "custom";

export interface HealthResponse {
  status: string;
}

export interface MarketSymbol {
  symbol: string;
  name: string;
}

export interface PriceHistory {
  symbol: string;
  period: string;
  dates: string[];
  closes: number[];
}

export interface RiskSimulationRequest {
  symbol: string;
  quantity: number;
  horizon_days?: number;
  n_paths?: number;
  method?: RiskMethod;
  stop_loss_pct?: number | null;
  seed?: number | null;
}

export interface PositionSizeRequest {
  account_value: number;
  max_loss_pct: number;
  stop_loss_pct: number;
  current_price: number;
}

export interface ConfidenceResult {
  badge: ConfidenceLabel;
  reasons: string[];
}

export interface DrawdownStats {
  mean_max_drawdown: number;
  percentile_95_max_drawdown: number;
}

export interface FanChartBand {
  percentile: number;
  position_values: number[];
}

export interface HistogramData {
  counts: number[];
  bin_edges: number[];
}

export interface RiskSimulationResponse {
  snapshot_id: number;
  score: number;
  label: RiskLabel;
  confidence: ConfidenceResult;
  value_at_risk: number;
  expected_shortfall: number;
  loss_probabilities: Record<string, number>;
  drawdown_stats: DrawdownStats;
  fan_chart_bands: FanChartBand[];
  histogram: HistogramData;
  method: RiskMethod;
  model_assumptions: string[];
  disclaimer: string;
}

export interface PositionSizeResponse {
  maximum_quantity: number;
  disclaimer: string;
}

export interface AccountCreateRequest {
  base_currency: string;
  starting_cash?: number;
}

export interface AccountCreateResponse {
  account_id: number;
  device_token: string;
}

export interface PositionSummary {
  symbol: string;
  quantity: number;
  avg_price: number;
  latest_price: number;
  market_value: number;
  unrealized_pnl: number;
}

export interface AccountSummaryResponse {
  account_id: number;
  base_currency: string;
  cash: number;
  positions: PositionSummary[];
  total_value: number;
}

export interface TradeCreateRequest {
  account_id: number;
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  snapshot_id?: number | null;
}

export interface TradeResponse {
  id: number;
  account_id: number;
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  executed_at: string;
  snapshot_id: number | null;
  risk_score: number | null;
  disclaimer: string;
}

export interface TradeReviewResponse {
  trade_id: number;
  symbol: string;
  snapshot_available: boolean;
  confidence: ConfidenceLabel | null;
  horizon_days: number | null;
  forecast_created_at: string | null;
  forecast_fan_chart_bands: FanChartBand[];
  actual_path: number[];
  actual_dates: string[];
  actual_final_value: number | null;
  holding_period_ended: boolean;
  inside_90_percent_range: boolean | null;
  disclaimer: string;
}

export interface PortfolioRiskRequest {
  horizon_days?: number;
  n_paths?: number;
  seed?: number | null;
}

export interface PortfolioBand {
  percentile: number;
  portfolio_values: number[];
}

export interface PortfolioRiskResponse {
  portfolio_value: number;
  score: number;
  label: RiskLabel;
  confidence: ConfidenceResult;
  value_at_risk_pct: number;
  value_at_risk_currency: number;
  expected_shortfall_pct: number;
  expected_shortfall_currency: number;
  loss_probabilities: Record<string, number>;
  fan_chart_bands: PortfolioBand[];
  correlation_symbols: string[];
  correlation_matrix: number[][];
  concentration_warning: string | null;
  disclaimer: string;
}

export type StressTestRequest =
  | {
      scenario: "covid_2020" | "gfc_2008";
      market_shock_pct?: never;
    }
  | {
      scenario: "custom";
      market_shock_pct: number;
    };

export interface StressHoldingResult {
  symbol: string;
  market_value: number;
  estimated_return_pct: number;
  estimated_beta: number | null;
  data_source: string;
}

export interface StressTestResponse {
  scenario: StressScenario;
  portfolio_value: number;
  portfolio_loss_currency: number;
  portfolio_loss_pct: number;
  holdings: StressHoldingResult[];
  assumptions: string[];
  disclaimer: string;
}

export interface CalibrationResponse {
  symbol: string;
  horizon: number;
  forecast_count: number;
  breach_count: number;
  expected_breach_rate: number;
  actual_breach_rate: number;
  kupiec_statistic: number;
  kupiec_p_value: number;
  verdict: string;
  forecasts: CalibrationForecast[];
}

export interface CalibrationForecast {
  forecast_date: string;
  training_cutoff_date: string;
  value_at_risk: number;
  actual_return: number;
  breach: boolean;
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail: unknown;

  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function detailMessage(detail: unknown): string | undefined {
  if (typeof detail === "string") {
    return detail;
  }
  if (isRecord(detail) && typeof detail.msg === "string") {
    return detail.msg;
  }
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => (isRecord(item) ? item.msg : undefined))
      .filter((message): message is string => typeof message === "string");
    if (messages.length > 0) {
      return messages.join("; ");
    }
  }
  return undefined;
}

function errorFromResponse(status: number, rawBody: string): ApiError {
  if (!rawBody) {
    return new ApiError(status, `Request failed with status ${status}.`);
  }

  try {
    const payload: unknown = JSON.parse(rawBody);
    const detail =
      isRecord(payload) && "detail" in payload ? payload.detail : payload;
    const message =
      detailMessage(detail) ??
      `Request failed with status ${status}.`;
    return new ApiError(status, message, detail);
  } catch (error: unknown) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    return new ApiError(status, rawBody, rawBody);
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      cache: "no-store",
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    const detail =
      error instanceof Error ? error.message : "The network request failed.";
    throw new ApiError(0, `Unable to reach the Sankat Meter API: ${detail}`, detail);
  }

  if (!response.ok) {
    throw errorFromResponse(response.status, await response.text());
  }
  return (await response.json()) as T;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Retrieve the backend health status. */
export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/api/health");
}

/** Search market symbols; Indian NSE tickers use the .NS suffix. */
export function searchMarketSymbols(
  query: string,
  signal?: AbortSignal,
): Promise<MarketSymbol[]> {
  const params = new URLSearchParams({ q: query });
  return request<MarketSymbol[]>(
    `/api/market/search?${params.toString()}`,
    signal ? { signal } : undefined,
  );
}

/** Retrieve adjusted-close history for a ticker and period. */
export function getPriceHistory(
  symbol: string,
  period = "3y",
  signal?: AbortSignal,
): Promise<PriceHistory> {
  const params = new URLSearchParams({ period });
  return request<PriceHistory>(
    `/api/market/${encodeURIComponent(symbol)}/history?${params.toString()}`,
    signal ? { signal } : undefined,
  );
}

/** Run single-symbol Monte Carlo risk simulation. */
export function simulateRisk(
  input: RiskSimulationRequest,
  signal?: AbortSignal,
): Promise<RiskSimulationResponse> {
  return request<RiskSimulationResponse>("/api/risk/simulate", {
    method: "POST",
    body: JSON.stringify(input),
    signal,
  });
}

/** Calculate a whole-unit position size from account and stop inputs. */
export function calculatePositionSize(
  input: PositionSizeRequest,
): Promise<PositionSizeResponse> {
  return postJson<PositionSizeResponse>("/api/risk/position-size", input);
}

/** Create a virtual-money paper-trading account. */
export function createAccount(
  input: AccountCreateRequest,
): Promise<AccountCreateResponse> {
  return postJson<AccountCreateResponse>("/api/accounts", input);
}

/** Retrieve an account with current positions and valuation. */
export function getAccount(
  accountId: number,
  signal?: AbortSignal,
): Promise<AccountSummaryResponse> {
  return request<AccountSummaryResponse>(
    `/api/accounts/${accountId}`,
    signal ? { signal } : undefined,
  );
}

/** Execute a paper trade at the latest adjusted close. */
export function createTrade(input: TradeCreateRequest): Promise<TradeResponse> {
  return postJson<TradeResponse>("/api/trades", input);
}

/** List a paper account's trade history. */
export function getTrades(
  accountId: number,
  signal?: AbortSignal,
): Promise<TradeResponse[]> {
  const params = new URLSearchParams({ account_id: String(accountId) });
  return request<TradeResponse[]>(
    `/api/trades?${params.toString()}`,
    signal ? { signal } : undefined,
  );
}

/** Retrieve the original forecast and actual price path for a trade. */
export function getTradeReview(
  accountId: number,
  tradeId: number,
  signal?: AbortSignal,
): Promise<TradeReviewResponse> {
  const params = new URLSearchParams({ account_id: String(accountId) });
  return request<TradeReviewResponse>(
    `/api/trades/${tradeId}/review?${params.toString()}`,
    signal ? { signal } : undefined,
  );
}

/** Simulate correlated risk for an account's current positions. */
export function getPortfolioRisk(
  accountId: number,
  input?: PortfolioRiskRequest,
  signal?: AbortSignal,
): Promise<PortfolioRiskResponse> {
  return input === undefined
    ? request<PortfolioRiskResponse>(`/api/portfolio/${accountId}/risk`, {
        method: "POST",
        signal,
      })
    : request<PortfolioRiskResponse>(`/api/portfolio/${accountId}/risk`, {
        method: "POST",
        body: JSON.stringify(input),
        signal,
      });
}

/** Run a historical or custom portfolio stress scenario. */
export function runPortfolioStress(
  accountId: number,
  input: StressTestRequest,
  signal?: AbortSignal,
): Promise<StressTestResponse> {
  return request<StressTestResponse>(`/api/portfolio/${accountId}/stress`, {
    method: "POST",
    body: JSON.stringify(input),
    signal,
  });
}

/** Retrieve walk-forward VaR breach calibration for a ticker. */
export function getCalibration(
  symbol: string,
  horizon = 21,
  signal?: AbortSignal,
): Promise<CalibrationResponse> {
  const params = new URLSearchParams({ horizon: String(horizon) });
  return request<CalibrationResponse>(
    `/api/calibration/${encodeURIComponent(symbol)}?${params.toString()}`,
    signal ? { signal } : undefined,
  );
}
