-- PedidoDulce: base de datos para Supabase (PostgreSQL)
-- Pega todo este archivo en Supabase > SQL Editor y pulsa "Run" una sola vez.
--
-- ¿Ya ejecutaste la versión anterior y todavía no tienes datos reales?
-- Ejecuta primero estas dos líneas (sin los guiones) y luego todo el archivo:
--   drop table if exists historial_estados, pagos, pedidos, clientes cascade;
--   drop function if exists revisar_pedido, anotar_estado, revisar_pago, confirmar_con_adelanto;


-- 1. tablas -------------------------------------------------------------------

create table clientes (
    id          bigint generated always as identity primary key,
    nombre      text not null check (trim(nombre) <> ''),
    telefono    text not null check (telefono ~ '^\+51 9[0-9]{2} [0-9]{3} [0-9]{3}$'),
    nota        text not null default '',
    creado_en   timestamptz not null default now()
);

create table pedidos (
    id                  bigint generated always as identity primary key,  -- se muestra como PD-0001
    cliente_id          bigint not null references clientes (id),
    fecha_entrega       timestamp not null,          -- hora local, tal como la escribe la repostera
    precio              numeric(10,2) not null check (precio > 0),
    plazo_adelanto      date not null,
    tipo                text not null default '',
    sabor               text not null default '',
    tamano              text not null default '',
    relleno             text not null default '',
    diseno              text not null default '',
    dedicatoria         text not null default '',
    notas               text not null default '',
    estado              text not null default 'En seguimiento'
                        check (estado in ('En seguimiento','Confirmado','Entregado','Cancelado','Perdido')),
    motivo_cancelacion  text not null default '',
    creado_en           timestamptz not null default now(),
    check (plazo_adelanto <= fecha_entrega::date)
);

create table pagos (
    id          bigint generated always as identity primary key,
    pedido_id   bigint not null references pedidos (id),
    monto       numeric(10,2) not null check (monto > 0),
    medio       text not null check (medio in ('Efectivo','Yape','Plin','Transferencia')),
    fecha       date not null,
    tipo        text not null default 'adelanto' check (tipo in ('adelanto','saldo')),  -- lo pone la base de datos
    creado_en   timestamptz not null default now()
);

create table historial_estados (
    id               bigint generated always as identity primary key,
    pedido_id        bigint not null references pedidos (id),
    estado_anterior  text,                 -- vacío cuando el pedido se crea
    estado_nuevo     text not null,
    nota             text not null default '',
    creado_en        timestamptz not null default now()
);

-- fotos de referencia: aquí va la ruta; el archivo se guarda en Storage (RF-10)
create table fotos_pedido (
    id          bigint generated always as identity primary key,
    pedido_id   bigint not null references pedidos (id),
    ruta        text not null unique,
    creado_en   timestamptz not null default now()
);

create index idx_pedidos_entrega on pedidos (fecha_entrega);
create index idx_pedidos_estado  on pedidos (estado);


-- 2. reglas de negocio (las cuida la base de datos) ---------------------------

-- reglas al crear o modificar un pedido
create function revisar_pedido() returns trigger
language plpgsql set search_path = public as $$
declare
    pagado numeric;
begin
    -- la entrega no puede ser anterior a este momento, en hora de Lima (RN-06)
    if (tg_op = 'INSERT' or new.fecha_entrega <> old.fecha_entrega)
       and new.fecha_entrega < date_trunc('minute', now() at time zone 'America/Lima') then
        raise exception 'La fecha y hora de entrega no pueden ser anteriores a la actual';
    end if;

    if tg_op = 'INSERT' then
        new.estado := 'En seguimiento';
        return new;
    end if;

    if old.estado in ('Entregado','Cancelado','Perdido') then
        raise exception 'Un pedido % ya no se puede modificar', lower(old.estado);
    end if;

    select coalesce(sum(monto), 0) into pagado from pagos where pedido_id = old.id;

    if new.precio < pagado then
        raise exception 'El precio no puede ser menor que lo ya pagado';
    end if;

    if new.estado <> old.estado then
        if not ( (old.estado = 'En seguimiento' and new.estado in ('Confirmado','Cancelado','Perdido'))
              or (old.estado = 'Confirmado' and new.estado in ('Entregado','Cancelado')) ) then
            raise exception 'No se puede pasar de % a %', old.estado, new.estado;
        end if;
        if new.estado = 'Confirmado' and pagado < new.precio * 0.5 then
            raise exception 'Para confirmar se necesita al menos el 50 %% de adelanto';
        end if;
    elsif new.estado = 'En seguimiento' and pagado >= new.precio * 0.5 then
        new.estado := 'Confirmado';   -- pasa si se rebaja el precio
    end if;

    return new;
end $$;

create trigger trg_revisar_pedido
before insert or update on pedidos
for each row execute function revisar_pedido();

-- cada cambio de estado queda anotado en el historial
create function anotar_estado() returns trigger
language plpgsql set search_path = public as $$
begin
    if tg_op = 'INSERT' then
        insert into historial_estados (pedido_id, estado_nuevo) values (new.id, new.estado);
    elsif new.estado <> old.estado then
        insert into historial_estados (pedido_id, estado_anterior, estado_nuevo, nota)
        values (new.id, old.estado, new.estado,
                case new.estado
                    when 'Confirmado' then 'Llegó el adelanto del 50 %'
                    when 'Cancelado'  then new.motivo_cancelacion
                    else ''
                end);
    end if;
    return new;
end $$;

create trigger trg_anotar_estado
after insert or update on pedidos
for each row execute function anotar_estado();

-- un pago no puede superar el saldo pendiente
create function revisar_pago() returns trigger
language plpgsql set search_path = public as $$
declare
    p       pedidos%rowtype;
    pagado  numeric;
begin
    select * into p from pedidos where id = new.pedido_id for update;
    select coalesce(sum(monto), 0) into pagado from pagos where pedido_id = new.pedido_id;

    if p.estado in ('Cancelado','Perdido') then
        raise exception 'No se registran pagos en un pedido %', lower(p.estado);
    end if;
    if new.monto > p.precio - pagado then
        raise exception 'El pago supera el saldo pendiente';
    end if;
    new.tipo := case when pagado < p.precio * 0.5 then 'adelanto' else 'saldo' end;
    return new;
end $$;

create trigger trg_revisar_pago
before insert on pagos
for each row execute function revisar_pago();

-- al llegar al 50 % el pedido se confirma solo
create function confirmar_con_adelanto() returns trigger
language plpgsql set search_path = public as $$
begin
    update pedidos
       set estado = 'Confirmado'
     where id = new.pedido_id
       and estado = 'En seguimiento'
       and (select sum(monto) from pagos where pedido_id = new.pedido_id) >= precio * 0.5;
    return new;
end $$;

create trigger trg_confirmar_con_adelanto
after insert on pagos
for each row execute function confirmar_con_adelanto();


-- máximo 5 fotos, y solo en pedidos que todavía se pueden editar
create function revisar_foto() returns trigger
language plpgsql set search_path = public as $$
declare
    id_pedido bigint := case when tg_op = 'DELETE' then old.pedido_id else new.pedido_id end;
    p         pedidos%rowtype;
begin
    select * into p from pedidos where id = id_pedido for update;

    if p.estado in ('Entregado','Cancelado','Perdido') then
        raise exception 'Un pedido % ya no se puede modificar', lower(p.estado);
    end if;
    if tg_op = 'DELETE' then
        return old;
    end if;
    if (select count(*) from fotos_pedido where pedido_id = id_pedido) >= 5 then
        raise exception 'Cada pedido admite hasta 5 fotos';
    end if;
    return new;
end $$;

create trigger trg_revisar_foto
before insert or delete on fotos_pedido
for each row execute function revisar_foto();


-- 3. seguridad: RLS y permisos ------------------------------------------------
-- Solo una usuaria con sesión iniciada puede ver o cambiar datos.
-- IMPORTANTE: desactiva el registro público en Authentication, si no,
-- cualquiera podría crearse una cuenta y entrar.

alter table clientes          enable row level security;
alter table pedidos           enable row level security;
alter table pagos             enable row level security;
alter table historial_estados enable row level security;
alter table fotos_pedido      enable row level security;

create policy solo_con_sesion on clientes          for all to authenticated using (true) with check (true);
create policy solo_con_sesion on pedidos           for all to authenticated using (true) with check (true);
create policy solo_con_sesion on pagos             for all to authenticated using (true) with check (true);
create policy solo_con_sesion on historial_estados for all to authenticated using (true) with check (true);
create policy solo_con_sesion on fotos_pedido      for all to authenticated using (true) with check (true);

revoke all on clientes, pedidos, pagos, historial_estados from anon, authenticated;
grant select, insert, update on clientes, pedidos to authenticated;
grant select, insert         on pagos, historial_estados to authenticated;
revoke all on fotos_pedido from anon, authenticated;
grant select, insert, delete on fotos_pedido to authenticated;


-- 4. almacenamiento de las fotos (Supabase Storage) ---------------------------
-- carpeta privada: solo JPG o PNG de hasta 5 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg','image/png'])
on conflict (id) do update
   set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png'];

drop policy if exists fotos_ver    on storage.objects;
drop policy if exists fotos_subir  on storage.objects;
drop policy if exists fotos_borrar on storage.objects;
create policy fotos_ver    on storage.objects for select to authenticated using (bucket_id = 'fotos');
create policy fotos_subir  on storage.objects for insert to authenticated with check (bucket_id = 'fotos');
create policy fotos_borrar on storage.objects for delete to authenticated using (bucket_id = 'fotos');
