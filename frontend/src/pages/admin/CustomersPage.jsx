import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, Search, Users } from 'lucide-react';
import { Card, Alert, Badge } from '@/components/ui/surfaces.jsx';
import { Input } from '@/components/ui/form-controls.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableSkeleton } from '@/components/ui/table.jsx';
import { EmptyState, Pagination, PageHeader, formatMoney } from '@/components/shared/index.jsx';
import { adminApi } from '@/services/endpoints.js';
import { normalizeError } from '@/services/api.js';
import { downloadBlob } from '@/lib/utils.js';

const GENDER_LABELS = {
  MALE: 'Male',
  FEMALE: 'Female',
  OTHER: 'Other',
  PREFER_NOT_TO_SAY: 'Prefer not to say',
};

export function CustomersPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const page = Number(params.get('page')) || 1;
  const [searchText, setSearchText] = useState(q);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (!value) next.delete(key);
      else next.set(key, String(value));
    }
    setParams(next);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchText !== q) update({ q: searchText.trim(), page: null });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    adminApi
      .listCustomers({ page, limit: 20, ...(q && { q }) })
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setError(normalizeError(err).message));
    return () => { cancelled = true; };
  }, [q, page]);

  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      const blob = await adminApi.exportCsv('customers', { ...(q && { q }) });
      downloadBlob(blob, 'customers.csv');
    } catch (err) {
      setError(normalizeError(err).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="admin-table-page flex h-full min-h-0 flex-col gap-6">
      <PageHeader
        title="Customers"
        description="Guests who have booked at your hotels."
        actions={<Button variant="secondary" size="sm" onClick={exportCsv} loading={exporting}><Download className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV</Button>}
      />

      <Card className="filter-panel p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
          <Input aria-label="Search customers" placeholder="Name, email or phone" className="pl-9" value={searchText} onChange={(e) => setSearchText(e.target.value)} />
        </div>
      </Card>

      {error && <Alert tone="error">{error}</Alert>}

      <Card className="admin-records-card min-h-0 flex-1 overflow-hidden">
        {data === null && !error ? (
          <TableSkeleton rows={3} />
        ) : data?.items.length === 0 ? (
          <EmptyState icon={Users} title={q ? 'No customers match this search' : 'No customers yet'} />
        ) : (
          <Table minWidth="720px">
            <caption className="sr-only">Customers</caption>
            <TableHeader>
              <tr>
                <TableHead>Customer</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Gender</TableHead>
                <TableHead>Bookings</TableHead>
                <TableHead>Total spend</TableHead>
                <TableHead>Last booking</TableHead>
                <TableHead>Joined</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {data?.items.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Link to={`/admin/customers/${c.id}`} className="font-medium text-[var(--text-strong)] hover:text-brand-700">{c.name || c.email}</Link>
                      {c.deletedAt ? <Badge tone="danger">Deleted</Badge> : !c.isActive && <Badge tone="danger">Inactive</Badge>}
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">{c.email}</p>
                  </TableCell>
                  <TableCell className="text-[var(--text-body)]">{c.phone || '—'}</TableCell>
                  <TableCell className="text-[var(--text-body)]">{c.gender ? (GENDER_LABELS[c.gender] ?? c.gender) : '—'}</TableCell>
                  <TableCell className="text-[var(--text-body)]">{c.bookingsCount}</TableCell>
                  <TableCell className="text-[var(--text-strong)]">{formatMoney(c.totalSpendMinor)}</TableCell>
                  <TableCell className="text-[var(--text-muted)]">{c.lastBookingAt ? new Date(c.lastBookingAt).toLocaleDateString('en-IN') : '—'}</TableCell>
                  <TableCell className="text-[var(--text-muted)]">{new Date(c.joinedAt).toLocaleDateString('en-IN')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {data && <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} onPageChange={(p) => update({ page: p })} />}
    </div>
  );
}
