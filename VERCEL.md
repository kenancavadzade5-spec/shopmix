# ShopMix üçün Vercel hazırlığı

Layihənin kök qovluğunu və Next.js presetini seçin. GitHub CI ilə eyni Node.js 24.x versiyasını istifadə edin. Asılılıqlar üçün `npm ci`, build üçün `npm run build` istifadə olunur. Çıxış qovluğunu Next.js presetinə buraxın.

## Vercel dəyişənləri

| Ad | Tətbiq sahəsi | Məqsəd |
| --- | --- | --- |
| `SITE_URL` | Production | Əsas HTTPS ünvanı. Yol, parametr və fraqment əlavə etməyin. Google girişinin, POST sorğularının və SEO ünvanlarının domeni uyğun olmalıdır. |
| `CJ_API_KEY` | Production, yalnız server | CJ məhsul axtarışı, stok, çatdırılma və import. Məxfi saxlayın. |
| `CJ_ACCESS_TOKEN` | İstəyə bağlı, yalnız server | Açarla alınan tokendən üstün tutulur. Avtomatik token alınması üçün boş saxlayın. |

Vercel-in sistem dəyişənləri `VERCEL_ENV`, `VERCEL_URL` və `VERCEL_PROJECT_PRODUCTION_URL` kodda oxunur. Preview üçün production `SITE_URL` dəyişənini paylaşmayın. Preview eyni Supabase layihəsinə qoşulur. Etibarsız branch-lərə məxfi açar verməyin.

## Xidmətlər

- Next.js tətbiqi Supabase layihəsinin ünvanını və açıq publishable açarını birbaşa koddan oxuyur. Layihə dəyişərsə `app/catalog.js`, `app/admin/rpc.mjs` və `app/auth/[action]/route.js` birlikdə yenilənməlidir.
- Supabase Auth-da Site URL əsas domenlə eyni olmalıdır. Redirect URLs siyahısına əsas domenin `/auth/callback` yolunu daxil edin. Google Cloud-da Supabase-in göstərdiyi `/auth/v1/callback` ünvanını yoxlayın. Google OAuth client ID və secret Supabase-də idarə edilir.
- Profil və ehtiyat kataloq ayrıca Render API-sindən asılıdır. API üçün `SUPABASE_URL` və `SUPABASE_PUBLISHABLE_KEY` lazımdır. `PORT` platformadan gəlir.
- Resend işçisi ayrıca prosesdir. Onun dəyişənləri `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `RESEND_FROM` və `SITE_URL`-dir. Göndərən domeni və növbəni işə salmazdan əvvəl yoxlayın. [İşçi təlimatı](supabase/ORDER_EMAILS.md).
- `.vercelignore` kökdəki `api/`, `supabase/`, `tests/` və lokal məxfi faylları Vercel paketindən kənarda saxlayır. API, miqrasiyalar və testlər GitHub-da qalır.

## GitHub yoxlaması

`git status --short -uall` ilə yeni faylları da nəzərdən keçirin. Miqrasiyaların köhnə adlarının silinməsini və yeni adlarını eyni commit-ə daxil edin. Bazada tətbiq olunmuş SQL-i təkrar icra etməyin. `.env*`, açar faylları, `.next/`, `.vercel/` və `node_modules/` repozitoriyaya daxil edilməməlidir.

Yerli yoxlamalar üçün `node --test tests/*.test.mjs`, `npm run build`, `npm audit --omit=dev --audit-level=high` və `git diff --check` işlədin. Production rejimində localhost-dan Google girişinə 400 cavabı gözlənilir. Təsdiqlənmiş HTTPS domenində giriş və geri dönüş ayrıca sınaq tələb edir.
