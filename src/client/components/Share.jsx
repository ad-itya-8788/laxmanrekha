import React, { useEffect, useState } from 'react';
import { Check, Link2, MessageCircle, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { money } from '../lib/format.js';

export function canonicalProductUrl(slug) {
  return new URL('/products/' + encodeURIComponent(slug), window.location.origin).toString();
}

export default function ShareProduct({ product, className = '' }) {
  const [copied, setCopied] = useState(false);
  const url = canonicalProductUrl(product.slug);
  const title = product.name + ' – LaxmanRekha';
  const text = product.name + ' · ' + money(product.price_paise) + ' at LaxmanRekha';

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Product link copied');
    } catch {
      window.prompt('Copy this product link', url);
    }
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }
    await copy();
  };

  const whatsapp = () => {
    window.open('https://wa.me/?text=' + encodeURIComponent(text + '\n' + url), '_blank', 'noopener,noreferrer');
  };

  return <div className={'lr-share ' + className}>
    <button type="button" className="lr-share-btn primary" onClick={share} aria-label="Share this product">
      <Share2 size={16} /> Share
    </button>
    <button type="button" className="lr-share-btn" onClick={whatsapp} aria-label="Share on WhatsApp">
      <MessageCircle size={16} /> WhatsApp
    </button>
    <button type="button" className="lr-share-btn" onClick={copy} aria-label="Copy product link">
      {copied ? <Check size={16} /> : <Link2 size={16} />} {copied ? 'Copied' : 'Copy link'}
    </button>
  </div>;
}
