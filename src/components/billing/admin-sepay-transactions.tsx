"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { useData } from "@/hooks/use-data";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { sepayStatusLabels, type SepayLogEntry } from "@/lib/billing";
import type { PaginationMeta } from "@/lib/pagination";
import { formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { ErrorState, LoadingSkeleton } from "@/components/ui/states";
import { billingDate } from "./billing";

const outcomeLabels: Partial<Record<SepayLogEntry["status"], string>> = {
  paid: "Thành công",
  credited_partial: "Đã nhận một phần",
  refund_pending: "Chờ hoàn",
  refunded: "Đã hoàn tiền",
};

export function AdminSepayTransactions() {
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const search = useDebouncedValue(query, 300);
  const { data, loading, error, refresh } = useData<{ items: SepayLogEntry[]; pagination: PaginationMeta }>(
    `/billing/admin/sepay-transactions?status=${status}&q=${encodeURIComponent(search)}&page=${page}&pageSize=${pageSize}`,
  );

  return <Card className="section-card" id="giao-dich-sepay">
    <h2>Giao dịch SePay</h2>
    <p className="field-help">Các khoản tiền vào SePay đã gửi đến web và kết quả mở gói Premium.</p>
    <div className="payment-filters">
      <label>Kết quả đối soát
        <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="all">Tất cả giao dịch</option>
          <option value="paid">Thành công</option>
          <option value="credited_partial">Đã nhận một phần</option>
          <option value="refund_pending">Chờ hoàn</option>
          <option value="refunded">Đã hoàn tiền</option>
          <option value="failed">Không xác nhận được</option>
        </select>
      </label>
      <label>Tìm giao dịch
        <input value={query} maxLength={120} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Mã đơn, mã SePay hoặc mã ngân hàng" />
      </label>
    </div>
    <Button type="button" variant="outline" size="sm" onClick={refresh} disabled={loading}>
      <RefreshCw size={15} /> Làm mới giao dịch
    </Button>
    {error ? <ErrorState message={error} retry={refresh} /> : loading || !data ? <LoadingSkeleton /> : data.items.length === 0 ? (
      <p className="field-help">Chưa có giao dịch phù hợp.</p>
    ) : <>
      <div className="table-scroll">
        <table aria-label="Lịch sử giao dịch SePay">
          <thead><tr><th scope="col">Giao dịch</th><th scope="col">Mã đơn</th><th scope="col">Tiền vào</th><th scope="col">Nhận lúc</th><th scope="col">Kết quả</th></tr></thead>
          <tbody>{data.items.map((item) => (
            <tr key={item.id}>
              <td><strong>SePay #{item.id}</strong><br />{item.gateway}{item.accountLast4 && ` · ••••${item.accountLast4}`}{item.bankReference && <><br /><small>{item.bankReference}</small></>}</td>
              <td>{item.orderCode || "—"}</td>
              <td>{formatNumber(Number(item.amount))}₫</td>
              <td>{billingDate(item.receivedAt)}</td>
              <td><Badge>{outcomeLabels[item.status] || "Không xác nhận được"}</Badge><br /><small>{sepayStatusLabels[item.status]}</small></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <Pagination meta={data.pagination} onPageChange={setPage} pageSizes={[20, 50]} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
    </>}
  </Card>;
}
