-- =====================================================
-- تراجع عن نوع الأدمن (كامل / محدود)
-- بيرجّع كل السياسات والأعمدة زي ما كانت. مفيش بيانات طلاب بتتأثر.
-- ملحوظة: لو فيه أدمن محدود موجود، بيتحول لكامل قبل ما العمود يتمسح.
-- =====================================================

begin;

update public.admins set admin_type = 'full' where admin_type = 'limited';

drop policy if exists admins_admin_select on public.admins;
drop policy if exists admins_admin_insert on public.admins;
drop policy if exists admins_admin_update on public.admins;
drop policy if exists admins_admin_delete on public.admins;

create policy admins_admin_insert on public.admins for insert with check (public.is_admin());
create policy admins_admin_delete on public.admins for delete using (public.is_admin());

drop policy if exists center_codes_full_admin_read on public.center_codes;
drop policy if exists subscription_requests_no_money on public.subscription_requests;
drop policy if exists honor_roll_full_admin_read on public.honor_roll_archives;
drop policy if exists coupons_full_admin_read on public.coupons;

drop view if exists public.admin_subscription_requests;
drop view if exists public.admin_honor_roll_archives;

drop function if exists public.admin_pending_requests();
drop function if exists public.admin_center_codes_list();
drop function if exists public.admin_unused_codes_count();
drop function if exists public.is_full_admin();

alter table public.admins drop constraint if exists admins_admin_type_check;
alter table public.admins drop column if exists admin_type;

commit;
