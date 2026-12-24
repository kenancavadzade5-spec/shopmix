# ShopMix sifariş məktublarının Render-də aktivləşdirilməsi

Mövcud `shopmix-mail-worker` xidməti aktivdirsə ikinci worker yaratmayın. Render-də xidmətin branch və Auto-Deploy ayarlarını yoxlayın. Yalnız mağaza interfeysi dəyişirsə, aktiv worker-i yenidən başlatmamaq üçün commit mesajına `[skip render]` əlavə etmək olar. Worker kodu və ya onun asılılıqları dəyişəndə həmin buraxılışı ayrıca yoxlayın.

**İlk işə salınma real məktubların göndərilməsini aktivləşdirir.** Worker gözləyən sifarişləri də götürür. Müştərilərə göndərişə icazə verilənədək xidməti yaratmayın və `npm run mail:worker` əmrini işə salmayın.

## 1. Hazırlıq

- GitHub-da seçilən branch-də `api/mail-worker.mjs`, `api/mail-queue.mjs`, `api/order-email.mjs`, `app/` və kökdəki paket fayllarının olduğunu yoxlayın. Hazırkı buraxılış `shopmix-release` branch-indədir.
- Eyni növbəni işlədən başqa aktiv prosesin olmadığını yoxlayın. Resend-də göndərən domen təsdiqlənmiş olmalıdır.
- Supabase SQL Editor-da yalnız sayları oxuyun. Gözləyən işlər varsa, göndərilməsinə icazəni əvvəlcədən dəqiqləşdirin.

```sql
select count(*) filter (where sent_at is null and failed_at is null) as pending,
       count(*) filter (where failed_at is not null) as failed,
       count(*) filter (where sent_at is not null) as accepted
from shopmix_private.order_emails;
```

## 2. Render parametrləri

Render Dashboard-da **New → Background Worker** seçin və GitHub-dakı ShopMix repozitoriyasını qoşun. Mövcud profil API-sinin start əmrini dəyişməyin.

| Parametr | Seçim |
| --- | --- |
| Name | `shopmix-mail-worker` |
| Branch | `shopmix-release` |
| Runtime | Node |
| Root Directory | Boş saxlayın, repozitoriyanın kökü istifadə olunsun |
| Build Command | `npm ci` |
| Start Command | `npm run mail:worker` |
| Instances | 1 |
| Auto-Deploy | İlk aktivləşdirmə üçün Off |

Node.js 24.x seçin. Planın qiymətini təsdiqdən əvvəl yoxlayın. Worker Supabase növbəsini özü oxuyur. HTTP portuna, DNS dəyişikliyinə və ayrıca Redis xidmətinə ehtiyac yoxdur.

## 3. Environment

Beş dəyişəni ayrıca worker xidmətinin Environment bölməsinə daxil edin. Lokal `.env.local` avtomatik köçürülmür. Faylı bütövlükdə yükləməyin.

| Dəyişən | Təyinat |
| --- | --- |
| `SUPABASE_URL` | ShopMix layihəsinin HTTPS API ünvanı |
| `SUPABASE_SECRET_KEY` | Eyni layihəyə aid server üçün secret key. Kod `sb_secret_` prefiksi gözləyir. |
| `RESEND_API_KEY` | Təsdiqlənmiş domen üçün göndəriş icazəli açar |
| `RESEND_FROM` | Təsdiqlənmiş göndərən adı və ünvanı |
| `SITE_URL` | Mağazanın əsas HTTPS ünvanı, sifariş linkləri üçün |

Məxfi açarları GitHub-a, brauzer dəyişənlərinə, build əmrinə və loglara yazmayın.

## 4. Aktivləşdirmə və nəzarət

1. Yalnız real göndəriş təsdiqləndikdən sonra xidməti yaradıb işə salın. Auto-Deploy ayarı ilk işə salınmanı bloklamır.
2. Logs bölməsində konfiqurasiya və bağlantı xətalarını yoxlayın. Boş növbədə proses hər 10 saniyədən bir sorğu edir və log yazmaya bilər.
3. `accepted` Resend-in məktubu qəbul etdiyini bildirir. Çatdırılmanı Resend panelindən yoxlayın. `retry` təkrar cəhdi, `failed` uğursuzluğu göstərir. Yuxarıdakı SQL ilə sayları yenidən yoxlayın.
4. Gözlənilməz göndəriş və ya davamlı xəta olarsa Render-də xidməti dayandırın (Suspend). Növbəni silməyin. Artıq qəbul edilmiş məktublar geri çağırılmır.

Təcrid olunmuş test üçün `node --test tests/order-email.test.mjs` işlədin. Bu testlər məktub göndərmir.

[Render Background Workers](https://render.com/docs/background-workers) · [ShopMix e-mail növbəsi](ORDER_EMAILS.md)
