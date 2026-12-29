import React, {useMemo, useState} from 'react';
import {
  Check,
  CheckCircle2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {CLOTHING_CATEGORIES, type ClothingItem} from '../../types';
import {
  adminCreateProductApi,
  adminDeleteProductApi,
  adminUpdateProductApi,
} from '../../services/adminApi';
import {compressImageFile, formatBdt} from '../../utils/imageUtils';
import {CatalogImage} from '../CatalogImage';
import {t, type AdminLang} from './adminI18n';
import {
  ConfirmDialog,
  EmptyState,
  SkeletonRows,
  StatusBadge,
  statusTone,
} from './adminUi';

interface AdminProductsPanelProps {
  lang: AdminLang;
  products: ClothingItem[];
  loading: boolean;
  onProductsChanged: () => Promise<void>;
}

type ProductFilterTab = 'ALL' | 'pending' | 'approved' | 'rejected' | 'archived';

export function AdminProductsPanel({
  lang,
  products,
  loading,
  onProductsChanged,
}: AdminProductsPanelProps) {
  const [filterTab, setFilterTab] = useState<ProductFilterTab>('ALL');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draftPrices, setDraftPrices] = useState<Record<string, string>>({});
  const [draftStocks, setDraftStocks] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<ClothingItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Add product modal state
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<string>(CLOTHING_CATEGORIES[0]);
  const [newPrice, setNewPrice] = useState('');
  const [newStockQty, setNewStockQty] = useState('');
  const [newSellerName, setNewSellerName] = useState('Oriyelle.com Official');
  const [newDesc, setNewDesc] = useState('');
  const [newImage, setNewImage] = useState('');
  const [creating, setCreating] = useState(false);

  const counts = useMemo(() => {
    return {
      ALL: products.filter((p) => p.publicationStatus !== 'archived').length,
      pending: products.filter(
        (p) => p.publicationStatus !== 'archived' && p.approvalStatus === 'pending',
      ).length,
      approved: products.filter(
        (p) =>
          p.publicationStatus !== 'archived' &&
          (p.approvalStatus || 'approved') === 'approved',
      ).length,
      rejected: products.filter(
        (p) => p.publicationStatus !== 'archived' && p.approvalStatus === 'rejected',
      ).length,
      archived: products.filter((p) => p.publicationStatus === 'archived').length,
    };
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (filterTab === 'archived') {
        if (p.publicationStatus !== 'archived') return false;
      } else {
        if (p.publicationStatus === 'archived') return false;
        const ap = p.approvalStatus || 'approved';
        if (filterTab !== 'ALL' && ap !== filterTab) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.shopName || p.sellerName || '').toLowerCase().includes(q)
      );
    });
  }, [products, filterTab, query]);

  const handleApproval = async (
    product: ClothingItem,
    next: 'approved' | 'rejected',
  ) => {
    setBusyId(product.id);
    setError(null);
    setNotice(null);
    try {
      await adminUpdateProductApi(product.id, {approvalStatus: next});
      setNotice(
        t(
          lang,
          `"${product.name}" → ${next === 'approved' ? 'অনুমোদিত' : 'প্রত্যাখ্যাত'} হয়েছে।`,
          `"${product.name}" marked as ${next}.`,
        ),
      );
      await onProductsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update approval.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveInline = async (product: ClothingItem) => {
    const rawPrice = draftPrices[product.id];
    const rawStock = draftStocks[product.id];
    const patch: Parameters<typeof adminUpdateProductApi>[1] = {};
    if (rawPrice !== undefined && rawPrice.trim() !== '') {
      const pNum = Number(rawPrice);
      if (Number.isFinite(pNum) && pNum > 0) patch.price = pNum;
    }
    if (rawStock !== undefined) {
      if (rawStock.trim() === '') {
        patch.stockQuantity = null;
      } else {
        const sNum = Number(rawStock);
        if (Number.isFinite(sNum) && sNum >= 0) patch.stockQuantity = Math.round(sNum);
      }
    }
    if (Object.keys(patch).length === 0) return;

    setBusyId(product.id);
    setError(null);
    setNotice(null);
    try {
      await adminUpdateProductApi(product.id, patch);
      setNotice(t(lang, `"${product.name}" আপডেট হয়েছে।`, `"${product.name}" saved.`));
      await onProductsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update product.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStock = async (product: ClothingItem) => {
    const nextAvail =
      product.availability === 'Available' ? 'Out of Stock' : 'Available';
    setBusyId(product.id);
    setError(null);
    try {
      await adminUpdateProductApi(product.id, {availability: nextAvail});
      await onProductsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update availability.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError(null);
    try {
      await adminDeleteProductApi(deleteTarget.id);
      setNotice(t(lang, 'পণ্যটি মুছে ফেলা হয়েছে।', 'Product deleted.'));
      setDeleteTarget(null);
      await onProductsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setNewImage(dataUrl);
    } catch {
      setError(t(lang, 'ছবিটি প্রসেস করা যায়নি।', 'Failed to process image.'));
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPrice || !newImage) {
      setError(t(lang, 'নাম, দাম ও ছবি আবশ্যক।', 'Name, price, and image are required.'));
      return;
    }
    setCreating(true);
    setError(null);
    try {
      await adminCreateProductApi({
        name: newName.trim(),
        category: newCategory,
        sellerName: newSellerName.trim() || 'Oriyelle.com Official',
        price: Number(newPrice),
        description: newDesc.trim(),
        imageUrl: newImage,
        inStock: true,
        stockQuantity: newStockQty.trim() !== '' ? Number(newStockQty) : null,
      });
      setShowAddModal(false);
      setNewName('');
      setNewPrice('');
      setNewStockQty('');
      setNewDesc('');
      setNewImage('');
      setNotice(t(lang, 'নতুন পণ্য সফলভাবে যুক্ত ও লাইভ হয়েছে।', 'Product added and published live.'));
      await onProductsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create product.');
    } finally {
      setCreating(false);
    }
  };

  if (loading && products.length === 0) {
    return <SkeletonRows rows={6} />;
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs px-4 py-2.5 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-4 py-2.5 rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Header controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              lang,
              'পণ্যের নাম, ক্যাটাগরি বা মার্চেন্ট খুঁজুন...',
              'Search product, category, or merchant...',
            )}
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t(lang, 'নতুন পণ্য যোগ', 'Add Product')}</span>
        </button>
      </div>

      {/* Approval Status Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['ALL', t(lang, 'সব সক্রিয়', 'All Active')],
            ['pending', t(lang, 'অনুমোদন বাকি', 'Pending')],
            ['approved', t(lang, 'অনুমোদিত', 'Approved')],
            ['rejected', t(lang, 'প্রত্যাখ্যাত', 'Rejected')],
            ['archived', t(lang, 'আর্কাইভ', 'Archived')],
          ] as Array<[ProductFilterTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilterTab(key)}
            className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md border whitespace-nowrap cursor-pointer ${
              filterTab === key
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {label} <span className="font-mono tabular-nums opacity-75">({counts[key]})</span>
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={t(lang, 'কোনো পণ্য পাওয়া যায়নি', 'No products in this view')}
          description={t(
            lang,
            'নতুন মার্চেন্ট পণ্য আপলোড করলে তা এখানে অনুমোদনের জন্য দেখাবে।',
            'New merchant product uploads appear here for approval review.',
          )}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'পণ্য', 'Product')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'অনুমোদন', 'Approval')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'দাম (৳)', 'Price (৳)')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'স্টক সংখ্যা', 'Qty')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'অবস্থা', 'Availability')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'অ্যাকশন', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const ap = p.approvalStatus || 'approved';
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className="w-10 h-12 rounded border border-slate-200 overflow-hidden bg-slate-100 shrink-0">
                            <CatalogImage src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate max-w-[210px]">
                              {p.name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {p.shopName || p.sellerName} · {p.category}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusBadge tone={statusTone(ap)}>{ap}</StatusBadge>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <input
                          type="number"
                          aria-label={`Price for ${p.name}`}
                          value={draftPrices[p.id] ?? String(p.price)}
                          onChange={(e) =>
                            setDraftPrices((prev) => ({...prev, [p.id]: e.target.value}))
                          }
                          className="w-20 px-2 py-1 text-right font-mono tabular-nums text-xs border border-slate-200 rounded bg-white focus:outline-none focus:border-emerald-700"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <input
                          type="number"
                          min={0}
                          aria-label={`Stock quantity for ${p.name}`}
                          placeholder="∞"
                          value={
                            draftStocks[p.id] !== undefined
                              ? draftStocks[p.id]
                              : p.stockQuantity !== null && p.stockQuantity !== undefined
                                ? String(p.stockQuantity)
                                : ''
                          }
                          onChange={(e) =>
                            setDraftStocks((prev) => ({...prev, [p.id]: e.target.value}))
                          }
                          className="w-16 px-2 py-1 text-right font-mono tabular-nums text-xs border border-slate-200 rounded bg-white focus:outline-none focus:border-emerald-700"
                        />
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handleToggleStock(p)}
                          className="cursor-pointer disabled:opacity-50"
                        >
                          <StatusBadge tone={statusTone(p.availability)}>
                            {p.availability === 'Available'
                              ? t(lang, 'ইন স্টক', 'In Stock')
                              : t(lang, 'স্টক আউট', 'Out of Stock')}
                          </StatusBadge>
                        </button>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {(draftPrices[p.id] !== undefined || draftStocks[p.id] !== undefined) && (
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void handleSaveInline(p)}
                              className="px-2 py-1 text-[11px] font-semibold bg-emerald-800 text-white rounded hover:bg-emerald-900 cursor-pointer"
                            >
                              {t(lang, 'সেভ', 'Save')}
                            </button>
                          )}
                          {ap !== 'approved' && (
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void handleApproval(p, 'approved')}
                              title={t(lang, 'অনুমোদন দিন', 'Approve')}
                              className="p-1.5 text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {ap === 'pending' && (
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void handleApproval(p, 'rejected')}
                              title={t(lang, 'প্রত্যাখ্যান করুন', 'Reject')}
                              className="p-1.5 text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => setDeleteTarget(p)}
                            title={t(lang, 'মুছে ফেলুন', 'Delete')}
                            className="p-1.5 text-slate-500 hover:text-rose-700 border border-slate-200 rounded hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-500 flex justify-between">
            <span>
              {t(
                lang,
                'টিপস: পুরোনো পণ্যগুলো স্বয়ংক্রিয়ভাবে Approved আছে; শুধু নতুন আপলোডগুলো Pending হবে।',
                'Legacy products remain Approved automatically; only new merchant uploads start as Pending.',
              )}
            </span>
            <span className="font-mono tabular-nums">
              {filtered.length} {t(lang, 'টি পণ্য', 'items')}
            </span>
          </div>
        </div>
      )}

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateProduct}
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-5 shadow-xl space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                {t(lang, 'নতুন পণ্য যোগ (অটো-অনুমোদিত)', 'Add Product (Auto-Approved)')}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t(lang, 'পণ্যের নাম *', 'Product Name *')}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {CLOTHING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newSellerName}
                onChange={(e) => setNewSellerName(e.target.value)}
                placeholder={t(lang, 'শপের নাম', 'Shop Name')}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="number"
                required
                min={1}
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder={t(lang, 'বিক্রয়মূল্য (৳) *', 'Price (৳) *')}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
              />
              <input
                type="number"
                min={0}
                value={newStockQty}
                onChange={(e) => setNewStockQty(e.target.value)}
                placeholder={t(lang, 'স্টক সংখ্যা (ঐচ্ছিক)', 'Stock Qty (optional)')}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <textarea
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder={t(lang, 'সংক্ষিপ্ত বিবরণ', 'Short description')}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-600 block">
                {t(lang, 'পণ্যের ছবি *', 'Product Photo *')}
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handleImagePick(e)}
                className="w-full text-xs"
              />
              {newImage && (
                <p className="text-[11px] text-emerald-700 font-medium">
                  {t(lang, 'ছবি প্রস্তুত হয়েছে।', 'Image ready to upload.')} ({formatBdt(Number(newPrice) || 0)})
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg cursor-pointer"
              >
                {t(lang, 'বাতিল', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 text-xs font-semibold bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
              >
                {creating
                  ? t(lang, 'সেভ হচ্ছে...', 'Saving...')
                  : t(lang, 'পাবলিশ করুন', 'Publish')}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        lang={lang}
        title={t(lang, 'পণ্যটি স্থায়ীভাবে মুছে ফেলবেন?', 'Delete this product?')}
        description={t(
          lang,
          `"${deleteTarget?.name || ''}" ডিলিট করলে স্টোর থেকে সরে যাবে।`,
          `"${deleteTarget?.name || ''}" will be permanently removed from the catalog.`,
        )}
        confirmLabel={t(lang, 'হ্যাঁ, মুছুন', 'Yes, delete')}
        loading={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
