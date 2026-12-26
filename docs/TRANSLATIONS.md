# Translation Contribution Guide

NeuroWealth uses `next-intl` for internationalization. We support multiple languages to serve a global audience.

For financial messages that include amounts, follow the [placeholder editing and preview workflow](#editing-interpolated-financial-copy).

## Adding a New Language

1. Update the supported locales in [the routing configuration](../frontend/src/i18n/routing.ts).
2. Create a new JSON file in `frontend/messages/` named with the locale code (e.g., `de.json` for German).
3. Copy the keys from `en.json` and translate the values.
4. Update the [language switcher](../frontend/src/components/LanguageSwitcher.tsx) to include the new language.

## Updating Existing Translations

Edit the relevant locale JSON file and keep its key structure aligned with [the English catalog](../frontend/messages/en.json). The request configuration loads one catalog for the resolved locale, so supply each translated key explicitly. See [the catalog loader](../frontend/src/i18n/request.ts).

## Editing interpolated financial copy

Use `Validation.amountExceedsBalance` as a worked example. The message describes
the user's available balance in USDC and takes a single ICU argument,
`{balance}`. The English and French catalogs put the same argument in different
sentences. The other four supported catalogs also use `{balance}`.
[English](../frontend/messages/en.json),
[French](../frontend/messages/fr.json),
[Spanish](../frontend/messages/es.json),
[Portuguese](../frontend/messages/pt.json),
[Chinese](../frontend/messages/zh.json),
[Japanese](../frontend/messages/ja.json).

The key is present in the catalogs but has no current application caller.
The deposit form currently gets validation copy from its schema. The preview
below supplies a local call site that exercises the actual catalog through
`next-intl`. For the production pattern used to select a locale and namespace,
see the [deposit layout](../frontend/src/app/%5Blocale%5D/deposit/layout.tsx).
For the deposit form's current validation source, see the
[deposit schema](../frontend/src/lib/depositSchema.ts).

| Example catalog value | Result with `t('amountExceedsBalance', { balance })` |
| --- | --- |
| `Le montant dépasse votre solde disponible de {balance} USDC.` | Matches. The caller supplies `balance`. |
| `Votre solde de {balance} USDC est insuffisant pour ce montant.` | Matches. The words and position of the argument can change. |
| `Le montant dépasse votre solde disponible de {amount} USDC.` | Mismatch. The caller supplies no `amount`, so formatting reports a missing argument. |
| `Le montant dépasse votre solde disponible.` | Mismatch. The sentence can render but loses the balance and unit. |

Before committing a copy edit, look up the full key and its arguments at the
call site. Compare the case-sensitive names and single braces in each locale
with the values passed by the caller. Preserve the meaning and the USDC unit.
Treat a placeholder rename as a coordinated change to the caller and every
locale. The [transaction locale script](../frontend/scripts/check-transaction-locales.js)
checks selected `ActionModal` strings for coverage. Placeholder parity still
needs a separate review.

### Preview a long message with a formatted balance

1. In a local working copy, use a longer French sentence from the table or
   extend it while retaining `{balance}` and `USDC`. Start the frontend using
   the [local development guide](LOCAL_DEVELOPMENT.md).
2. Create a temporary `frontend/src/app/[locale]/translation-preview/page.tsx`
   with the example below. It uses the real French catalog and formats a sample
   balance for display. It does not connect a wallet or submit a transaction.

   ```tsx
   import { getTranslations } from 'next-intl/server';

   export default async function TranslationPreview() {
     const locale = 'fr';
     const t = await getTranslations({ locale, namespace: 'Validation' });
     const balance = new Intl.NumberFormat(locale, {
       minimumFractionDigits: 2,
       maximumFractionDigits: 2,
     }).format(1234567.89);

     return (
       <main className="mx-auto w-full max-w-sm p-4">
         <p className="text-sm">
           {t('amountExceedsBalance', { balance })}
         </p>
       </main>
     );
   }
   ```

3. Open `http://localhost:3000/fr/translation-preview`. Check that the sentence
   displays the grouped balance `1 234 567,89` followed by `USDC`. Resize to
   320 CSS pixels and check that the full amount, unit, and message remain
   readable without clipping. Keep the formatted number in the message only.
   Amount inputs have their own parsing rules. See the
   [money input helpers](../frontend/src/lib/moneyInput.ts) and
   [locale width notes](../frontend/messages/LOCALE_WIDTH_ANNOTATIONS.md).
4. Remove the temporary route and revert any sample copy you used solely for
   the preview.
