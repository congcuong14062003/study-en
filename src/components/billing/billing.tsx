"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as Tabs from "@radix-ui/react-tabs";
import { Copy, CreditCard, History, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/hooks/use-data";
import { api, formatNumber } from "@/lib/utils";
import { isAwaitingTransfer, isOpenTransferOrder, paymentStatusLabels, remainingTransferAmount, type BillingAccount, type BillingConfig, type TransferOrder } from "@/lib/billing";
import { Card, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingSkeleton } from "@/components/ui/states";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PageHeading } from "@/components/dashboard/dashboard";
import { watchPaymentOrder } from "./payment-watcher";
import { LearnerRefunds, PaymentPolicy } from "./billing-refunds";

export function billingDate(value: string | null) {
  return value ? new Date(value).toLocaleString("vi-VN") : "—";
}
async function copy(value: string) {
  try { await navigator.clipboard.writeText(value); toast.success("Đã sao chép"); }
  catch { toast.error("Không sao chép được. Anh/chị có thể chọn và sao chép nội dung bên dưới."); }
}
export async function uploadPaymentImage(path: string, file: File) {
  if (file.size > 2000000) throw new Error("Ảnh phải nhỏ hơn 2 MB.");
  const body = new FormData();
  body.set("file", file);
  const response = await fetch(`/api/billing/${path}`, { method: "POST", body });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || `Không tải được ảnh (HTTP ${response.status}).`);
  return data;
}
export function BankQr({ url, preview = false }: { url: string; preview?: boolean }) {
  const [failed, setFailed] = useState(false);
  return <div className="payment-qr-panel">
    {failed ? <div className="payment-warning" role="status">
      <p>Chưa tải được QR từ VietQR. Kiểm tra mã ngân hàng, kết nối mạng hoặc chuyển khoản thủ công theo thông tin bên cạnh.</p>
      <Button type="button" size="sm" variant="outline" onClick={() => setFailed(false)}>Tải lại QR</Button>
    </div> : <img className="payment-qr" src={url} referrerPolicy="no-referrer" alt={preview ? "QR xem trước theo thông tin ngân hàng đang nhập" : "Mã QR chuyển khoản của đơn này"} onError={() => setFailed(true)} />}
    {preview && <p className="field-help">QR xem trước tài khoản nhận, chưa có số tiền hoặc mã đơn. Bấm Lưu cấu hình để áp dụng cho đơn mới.</p>}
  </div>;
}
export function TransferDetails({ order, showPaymentInstructions = true }: { order: TransferOrder; showPaymentInstructions?: boolean }) {
  const remaining = remainingTransferAmount(order);
  const hasPartialPayment = isOpenTransferOrder(order.status) && Number(order.receivedAmount) > 0;
  const qrUrl = showPaymentInstructions
    ? order.qrCodeUrl || (!hasPartialPayment && order.qrImageId ? `/api/billing/images/${order.qrImageId}` : null)
    : null;
  return <div className="transfer-details">
    <div className="transfer-heading"><strong>{order.providerId}</strong><Badge>{paymentStatusLabels[order.status] || order.status}</Badge></div>
    <div className={qrUrl ? "transfer-grid" : "transfer-details-only"}>
      {qrUrl && <BankQr key={qrUrl} url={qrUrl} />}
      <dl className="transfer-facts">
        <div><dt>Gói</dt><dd>Premium · {order.period === "yearly" ? "12 tháng" : "1 tháng"}</dd></div>
        <div><dt>Giá của đơn</dt><dd className="transfer-amount">{formatNumber(order.amount)}₫</dd></div>
        {order.receivedAmount != null && <div><dt>{hasPartialPayment ? "Đã nhận" : "Số tiền thực nhận"}</dt><dd>{formatNumber(Number(order.receivedAmount))}₫</dd></div>}
        {hasPartialPayment && <div><dt>Còn thiếu</dt><dd className="transfer-amount">{formatNumber(remaining)}₫</dd></div>}
        {order.bankName && <div><dt>Ngân hàng</dt><dd>{order.bankName}</dd></div>}
        {showPaymentInstructions && <>
          <div><dt>Chủ tài khoản</dt><dd>{order.accountName}</dd></div>
          <div><dt>Số tài khoản</dt><dd>{order.accountNumber} <Button size="icon" variant="ghost" aria-label="Sao chép số tài khoản" onClick={() => void copy(order.accountNumber || "")}><Copy size={15} /></Button></dd></div>
          <div><dt>Nội dung chuyển khoản</dt><dd><code>{order.providerId}</code> <Button size="icon" variant="ghost" aria-label="Sao chép nội dung chuyển khoản" onClick={() => void copy(order.providerId)}><Copy size={15} /></Button></dd></div>
        </>}
      </dl>
    </div>
    {showPaymentInstructions && <p className="payment-warning">
      {qrUrl ? hasPartialPayment ? "Quét QR mới để thanh toán phần còn thiếu. " : "QR đã điền sẵn thông tin chuyển khoản. " : "Hãy nhập thông tin chuyển khoản bên trên. "}
      Kiểm tra người nhận và chuyển đúng <strong>{formatNumber(remaining)}₫</strong> với nội dung <strong>{order.providerId}</strong>.
      {order.status === "awaiting_transfer" && " Nếu đã chuyển sai số tiền, hãy liên hệ hỗ trợ để đối soát trước khi chuyển thêm."}
    </p>}
    {showPaymentInstructions && order.instructions && <p className="payment-instructions">{order.instructions}</p>}
    {order.transferNote && <p><strong>Thông tin học viên:</strong> {order.transferNote}</p>}
    {order.receiptId && <a className="text-link" href={`/api/billing/images/${order.receiptId}`} target="_blank" rel="noreferrer">Xem ảnh biên lai đã gửi</a>}
    {order.reviewNote && <p className="payment-warning"><strong>Ghi chú đối soát:</strong> {order.reviewNote}</p>}
    {order.status === "paid" && <p className="success-message">Premium đã được mở. {order.premiumUntil ? `Thời hạn sau giao dịch: ${billingDate(order.premiumUntil)}.` : "Không giới hạn thời hạn."}</p>}
  </div>;
}
function LearnerOrder({ order, automatic, checkout = false, onChange }: { order: TransferOrder; automatic: boolean; checkout?: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [showManualReview, setShowManualReview] = useState(false);
  const awaitingTransfer = isAwaitingTransfer(order.status);
  const canTransfer = checkout && awaitingTransfer;
  const canCancel = canTransfer && order.status === "awaiting_transfer";
  async function action(kind: "report" | "cancel") {
    if (kind === "cancel" && !window.confirm("Chỉ hủy nếu bạn CHƯA chuyển tiền. Hủy đơn này?")) return;
    setBusy(true); setError("");
    try {
      await api(`/billing/orders/${order.id}/${kind}`, { method: "POST", body: JSON.stringify({ transferNote: note }) });
      toast.success(kind === "report" ? "Đã gửi admin đối soát. Premium chỉ mở sau khi xác nhận tiền thực nhận." : "Đã hủy đơn chưa thanh toán.");
      onChange();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function receipt(file?: File) {
    if (!file) return;
    setBusy(true); setError("");
    try { await uploadPaymentImage(`orders/${order.id}/receipt`, file); toast.success("Đã tải biên lai. Hãy bấm Đã chuyển khoản để gửi đối soát."); onChange(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <>
    <TransferDetails order={order} showPaymentInstructions={awaitingTransfer} />
    <LearnerRefunds order={order} onChange={onChange} />
    {automatic && canTransfer && <div className="payment-report">
      <p role="status">Đang chờ ngân hàng xác nhận qua SePay. Premium sẽ tự mở khi số tiền và mã đơn khớp. Trang này tự cập nhật.</p>
      <div className="payment-actions">
        <Button variant="outline" aria-expanded={showManualReview} onClick={() => setShowManualReview((visible) => !visible)}>Đã chuyển nhưng chưa thấy cập nhật</Button>
        {canCancel && <Button variant="outline" disabled={busy} onClick={() => void action("cancel")}>Hủy đơn chưa chuyển tiền</Button>}
      </div>
    </div>}
    {(order.status === "rejected" || (canTransfer && (!automatic || showManualReview))) && <div className="payment-report">
      <label>Ảnh biên lai (tùy chọn, PNG/JPEG/WebP dưới 2 MB)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => { void receipt(e.target.files?.[0]); e.target.value = ""; }} /></label>
      <label>Thông tin chuyển khoản (tên người chuyển / mã giao dịch, tùy chọn)<textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} disabled={busy} placeholder="Không gửi mật khẩu, OTP hoặc thông tin thẻ." /></label>
      <p className="field-help">Biên lai không thay thế xác nhận từ ngân hàng. Chỉ bấm nút bên dưới sau khi đã chuyển khoản thành công.</p>
      <div className="payment-actions"><Button disabled={busy} onClick={() => void action("report")}>{busy ? "Đang xử lý…" : order.status === "rejected" ? "Yêu cầu đối soát lại đơn này" : "Tôi đã chuyển khoản · Gửi đối soát"}</Button>{!automatic && canCancel && <Button variant="outline" disabled={busy} onClick={() => void action("cancel")}>Hủy đơn chưa chuyển tiền</Button>}</div>
    </div>}
    {order.status === "pending_review" && <p className="payment-warning">Yêu cầu đã đến admin. Đang chờ kiểm tra số tiền, nội dung và giao dịch thực nhận. Không chuyển thêm tiền cho đơn này.</p>}
    {order.status === "rejected" && <p className="field-help">Nếu bạn đã chuyển tiền, hãy liên hệ quản trị viên và cung cấp mã đơn này để đối soát lại; không chuyển lại tiền chỉ vì đơn bị từ chối.</p>}
    {error && <p className="error-message" role="alert">{error}</p>}
  </>;
}
export function BillingPage({ linkedOrderId }: { linkedOrderId?: string }) {
  const router = useRouter();
  const config = useData<BillingConfig>("/billing/config");
  const account = useData<BillingAccount>("/billing/orders");
  const linkedOrder = useData<{ order: TransferOrder | null }>(
    linkedOrderId ? `/billing/orders/${encodeURIComponent(linkedOrderId)}` : null,
  );
  const [busy, setBusy] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<"monthly" | "yearly" | null>(null);
  const [tab, setTab] = useState(linkedOrderId ? "history" : "checkout");
  const [historyOrderId, setHistoryOrderId] = useState<string | null>(linkedOrderId ?? null);
  const historyButton = useRef<HTMLButtonElement | null>(null);
  const historyTab = useRef<HTMLButtonElement | null>(null);
  const previousSubscription = useRef<string | undefined>(undefined);
  const active = account.data?.orders.find((order) => isOpenTransferOrder(order.status));
  const activeId = active?.id;
  const activeUserId = active?.userId;
  const linked = linkedOrder.data?.order;
  const historyOrder = account.data?.orders.find((order) => order.id === historyOrderId)
    ?? (linked?.id === historyOrderId ? linked : null);
  const automaticActive = !!active && !!account.data?.automaticOrderIds.includes(active.id);
  const hasPendingRefund = Boolean(
    account.data?.orders.some((order) => order.refunds?.some((refund) => refund.status !== "completed")) ||
    linked?.refunds?.some((refund) => refund.status !== "completed"),
  );
  const subscriptionSnapshot = account.data ? JSON.stringify(account.data.subscription) : undefined;
  useEffect(() => {
    if (activeId && activeUserId) watchPaymentOrder({ id: activeId, userId: activeUserId });
  }, [activeId, activeUserId]);
  useEffect(() => {
    window.addEventListener("focus", account.refresh);
    return () => window.removeEventListener("focus", account.refresh);
  }, [account.refresh]);
  useEffect(() => {
    if (account.loading || (!activeId && !hasPendingRefund)) return;
    const timer = window.setTimeout(() => {
      account.refresh();
      if (linkedOrderId) linkedOrder.refresh();
    }, automaticActive ? 5000 : 20000);
    return () => window.clearTimeout(timer);
  }, [account.loading, account.refresh, activeId, automaticActive, hasPendingRefund, linkedOrderId, linkedOrder.refresh]);
  useEffect(() => {
    if (subscriptionSnapshot === undefined) return;
    if (previousSubscription.current !== undefined && previousSubscription.current !== subscriptionSnapshot) {
      router.refresh();
    }
    previousSubscription.current = subscriptionSnapshot;
  }, [router, subscriptionSnapshot]);
  async function create() {
    if (!selectedPeriod || busy) return;
    setBusy(true);
    try {
      const order = await api<TransferOrder>("/billing/orders", {
        method: "POST",
        body: JSON.stringify({ period: selectedPeriod }),
      });
      watchPaymentOrder(order);
      setSelectedPeriod(null);
      account.refresh();
      toast.success("Đơn thanh toán đã sẵn sàng.");
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }
  if (!account.data || !config.data) {
    const error = account.error || config.error;
    return error ? <ErrorState message={error} retry={() => { account.refresh(); config.refresh(); }} /> : <LoadingSkeleton />;
  }
  const sub = account.data.subscription;
  const premium = sub?.plan === "PREMIUM" && sub.status === "active" && (!sub.currentPeriodEnd || Date.parse(sub.currentPeriodEnd) > Date.now());
  const lifetime = premium && !sub.currentPeriodEnd;
  const plans = [
    { period: "monthly", label: "Premium 1 tháng", amount: config.data.monthlyAmount },
    { period: "yearly", label: "Premium 12 tháng", amount: config.data.yearlyAmount },
  ] as const;
  function refreshOrders() {
    account.refresh();
    if (linkedOrderId) linkedOrder.refresh();
  }
  return <>
    <PageHeading title="Gói học & thanh toán" description={config.data.automaticReconciliation ? "Chuyển khoản VietQR, xác nhận tự động qua SePay." : "Chuyển khoản ngân hàng, đối soát bởi quản trị viên."}><Button variant="outline" onClick={() => { refreshOrders(); config.refresh(); router.refresh(); }}><RefreshCw size={16} /> Cập nhật trạng thái</Button></PageHeading>
    <Card className="section-card payment-summary"><ShieldCheck /><div><h2>{premium ? "Premium đang hoạt động" : "Bạn đang dùng gói Free"}</h2><p>{premium ? sub.currentPeriodEnd ? `Có hiệu lực đến ${billingDate(sub.currentPeriodEnd)}.` : "Premium không giới hạn thời hạn." : config.data.enabled ? "Gói Premium mở sau khi giao dịch được xác nhận." : "Đăng ký Premium hiện tạm dừng."}</p></div></Card>
    <PaymentPolicy />
    <Tabs.Root value={tab} onValueChange={setTab}>
      <Tabs.List className="billing-tabs" aria-label="Gói học và thanh toán">
        <Tabs.Trigger className="btn btn-outline" value="checkout"><CreditCard size={16} aria-hidden="true" /> Đăng ký / gia hạn</Tabs.Trigger>
        <Tabs.Trigger className="btn btn-outline" value="history" ref={historyTab}><History size={16} aria-hidden="true" /> Lịch sử giao dịch</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="checkout">
        {active ? <Card className="section-card">
          <LearnerOrder key={active.id} order={active} automatic={automaticActive} checkout onChange={account.refresh} />
        </Card> : <Card className="section-card">
          <h2>{premium ? "Gia hạn Premium" : "Đăng ký Premium"}</h2>
          {lifetime ? <p>Gói của bạn không giới hạn thời hạn.</p> : config.data.enabled ? (
            <form onSubmit={(event) => {
              event.preventDefault();
              void create();
            }}>
              <fieldset className="billing-plan-options" disabled={busy}>
                <legend>Chọn thời hạn gói</legend>
                {plans.map(({ period, label, amount }) => (
                  <label className="billing-plan-option" key={period}>
                    <input
                      type="radio"
                      name="billing-period"
                      value={period}
                      checked={selectedPeriod === period}
                      onChange={() => setSelectedPeriod(period)}
                    />
                    <span>{label}<strong>{formatNumber(amount)}₫</strong></span>
                  </label>
                ))}
              </fieldset>
              <div className="billing-plan-confirm">
                <p className="field-help" id="billing-plan-help">
                  Xác nhận để tạo đơn và nhận mã QR riêng. Bạn thanh toán bằng cách quét mã trong ứng dụng ngân hàng.
                </p>
                <Button type="submit" disabled={busy || !selectedPeriod} aria-describedby="billing-plan-help">
                  {busy ? "Đang tạo đơn…" : "Xác nhận chọn gói"}
                </Button>
              </div>
            </form>
          ) : <p>Đăng ký Premium hiện tạm dừng.</p>}
        </Card>}
      </Tabs.Content>
      <Tabs.Content value="history">
        <Card className="section-card">
          <h2>Lịch sử giao dịch đăng ký</h2>
          <p className="field-help">Chọn một đơn để xem chi tiết. Đơn còn chờ thanh toán có mã QR cho số tiền cần chuyển.</p>
          {linkedOrderId && !historyOrder && (linkedOrder.error || linkedOrder.data?.order === null) && (
            <p className="payment-warning" role="status">
              {linkedOrder.error
                ? "Chưa tải được giao dịch từ liên kết. Vui lòng cập nhật trạng thái và thử lại."
                : "Giao dịch từ liên kết không có trong tài khoản này."}
            </p>
          )}
          {!account.data.orders.length && <p>Chưa có đơn thanh toán nào.</p>}
          <div className="payment-history">{account.data.orders.map((order) => (
            <button type="button" key={order.id} aria-haspopup="dialog" onClick={(event) => {
              historyButton.current = event.currentTarget;
              setHistoryOrderId(order.id);
            }}>
              <span><strong>{order.providerId}</strong><small>{billingDate(order.createdAt)}</small></span>
              <span>
                {formatNumber(order.status === "paid" && order.receivedAmount != null ? Number(order.receivedAmount) : order.amount)}₫
                <small>{paymentStatusLabels[order.status] || order.status}</small>
                {order.refunds?.some((refund) => refund.status === "awaiting_details")
                  ? <small className="billing-history-qr">Nhập tài khoản nhận hoàn</small>
                  : order.refunds?.some((refund) => refund.status !== "completed") && <small>Chờ hoàn khoản chuyển thừa</small>}
                {order.status === "partially_paid" && <small>Còn thiếu {formatNumber(remainingTransferAmount(order))}₫</small>}
                {isAwaitingTransfer(order.status) && <small className="billing-history-qr">Xem mã QR và nội dung chuyển khoản</small>}
              </span>
            </button>
          ))}</div>
        </Card>
      </Tabs.Content>
    </Tabs.Root>
    <Dialog open={Boolean(historyOrder)} onOpenChange={(open) => { if (!open) setHistoryOrderId(null); }}>
      {historyOrder && <DialogContent className={isAwaitingTransfer(historyOrder.status) ? "payment-dialog" : undefined} onCloseAutoFocus={(event) => {
        event.preventDefault();
        (historyButton.current ?? historyTab.current)?.focus();
      }}>
        <DialogTitle>Chi tiết giao dịch</DialogTitle>
        <DialogDescription>Tạo lúc {billingDate(historyOrder.createdAt)}</DialogDescription>
        <LearnerOrder key={historyOrder.id} order={historyOrder} automatic={false} onChange={refreshOrders} />
      </DialogContent>}
    </Dialog>
  </>;
}
