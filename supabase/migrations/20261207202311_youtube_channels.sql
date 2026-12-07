-- YouTube channels and processed videos (#19).

create table if not exists public.youtube_channels (
  channel_id text primary key check (channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
  name       text not null,
  avatar_url text not null default '',
  status     text not null default 'active' check (status in ('active', 'muted')),
  created_at timestamptz not null default now()
);

-- Processed videos, so none is paid to Gemini twice. No foreign key: a row outlives its channel.
create table if not exists public.youtube_seen_videos (
  video_id          text primary key,
  channel_id        text not null,
  outcome           text not null check (outcome in ('article', 'merged', 'skipped', 'description')),
  seconds_processed integer not null default 0 check (seconds_processed >= 0),
  processed_at      timestamptz not null default now()
);

create index if not exists idx_youtube_seen_videos_processed_at
  on public.youtube_seen_videos (processed_at);

alter table public.youtube_channels enable row level security;
revoke all on table public.youtube_channels from anon, authenticated;
grant all on table public.youtube_channels to service_role;
alter table public.youtube_seen_videos enable row level security;
revoke all on table public.youtube_seen_videos from anon, authenticated;
grant all on table public.youtube_seen_videos to service_role;

insert into public.youtube_channels (channel_id, name, avatar_url) values
  ('UCam8T03EOFBsNdR0thrFHdQ', 'VEGETTA777', 'https://yt3.ggpht.com/hHrNKyAZYQuWOeu4ta8bkV12DXH7ytaR1HOaC3MTUcT9rLjuut-AZs909zoC0s3pgCUJKUgGhw=s240-c-k-c0x00ffffff-no-rj'),
  ('UC8rNKrqBxJqL9izOOMxBJtw', 'Willyrex', 'https://yt3.ggpht.com/Oh9q_h3hZNr2srimziqlG6zJ1mLrznLMWBMQngre-sUIJj8e40teHcDL-5qyVLZr6sTeF-Tz2Q=s240-c-k-c0x00ffffff-no-rj'),
  ('UCHIwQiZhIn6fm5b_IilqBbQ', 'DaniRep | +6 Vídeos Diarios De GTA 5 Online!', 'https://yt3.ggpht.com/ytc/AIdro_kIu-7ckeZ7G_crrA5-OIa9DKwOBnKM7fdNXB47gYKsOuk=s240-c-k-c0x00ffffff-no-rj'),
  ('UCXtxgWwk55kVJo9lCCZRdmg', 'Veritasium en español', 'https://yt3.ggpht.com/eEzOCQszM2PCifAaJlJhjRsewotTEIqDdqt9YN4qS2Y-JldCdUMHW19ULcIqd-3WvQi70qvENqU=s240-c-k-c0x00ffffff-no-rj'),
  ('UCMiJRAwDNSNzuYeN2uWa0pA', 'Mrwhosetheboss', 'https://yt3.ggpht.com/QFI5OsUuSRHV-YpwksnVqpqWC19gjU55smnxPzLVU5Y5ohqKIkxq21nV_VfBJhvanYeMBot21A=s240-c-k-c0x00ffffff-no-rj'),
  ('UCbrSe4uBIeqJweOYnJAOsrw', 'EverythingProfessor', 'https://yt3.ggpht.com/PVwMkne1VXtCkmz8p-yHAxfLWi1TPu9lXeInYatfa6sr_nN5Q4gnIQSteRjMn4VrrSMalZcF=s240-c-k-c0x00ffffff-no-rj'),
  ('UCY1kMZp36IQSyNx_9h4mpCg', 'Mark Rober', 'https://yt3.ggpht.com/ytc/AIdro_ksXY2REjZ6gYKSgnWT5jC_zT9mX900vyFtVinR8KbHww=s240-c-k-c0x00ffffff-no-rj'),
  ('UCVUhIjFt6RaMYpjjEseoDaA', 'rickyedit', 'https://yt3.ggpht.com/Tj63R3MXV1J3HlUya-zfatXCcSMiq_-RbiXjLNSMf3XgkgL18WuxFuMf8PvlL1XAdv4u06Fk0a0=s240-c-k-c0x00ffffff-no-rj'),
  ('UCaY_-ksFSQtTGk0y1HA_3YQ', 'Ibai', 'https://yt3.ggpht.com/O6lYKqFZx8yaiGmdiiGrYPo8zforsJrxqNdCDfkzeWcqBYO5rOoiCPsZwGWKfyZlNXRUKZI0hQ=s240-c-k-c0x00ffffff-no-rj'),
  ('UCbdSYaPD-lr1kW27UJuk8Pw', 'QuantumFracture', 'https://yt3.ggpht.com/ytc/AIdro_lJpHTSZBbl8uWZMuctVo5UG_Xj7H_haXqIZL2yDsmFkUY=s240-c-k-c0x00ffffff-no-rj'),
  ('UCBJycsmduvYEL83R_U4JriQ', 'Marques Brownlee', 'https://yt3.ggpht.com/qu4TmIaYUlS41-dJ9gZ7DUR3nilvmB5_11i6OKSdvNnBNiyOusZP1bMN6ICnuxtjFBb6ioKgRQ=s240-c-k-c0x00ffffff-no-rj'),
  ('UCBS1NUWY7oC6FFHaXQy4zAA', 'Zach''s Tech Turf', 'https://yt3.ggpht.com/u_qUyuvPxysFAlmVypBaTtXFYW81vbWMAWl0xxjo-K1kP34KEIXj69iOn6ZqoYFBZWPIpEy-bg=s240-c-k-c0x00ffffff-no-rj'),
  ('UCXuqSBlHAE6Xw-yeJA0Tunw', 'Linus Tech Tips', 'https://yt3.ggpht.com/gnvYLhXy8FAlPXZ2RTrkrgj-5kyt0vdE2FUGVOiKGdEZIa-wN5A-7nwZBlWJLzUMmoh1NWAU=s240-c-k-c0x00ffffff-no-rj'),
  ('UC36xmz34q02JYaZYKrMwXng', 'Nate Gentile', 'https://yt3.ggpht.com/bsvlD3rLbbYBhHF75p4BugJ2Z6ZcOU5flR7EY9W304sGomOcUlhipZoVg7SfhpLJV0RGatJlig=s240-c-k-c0x00ffffff-no-rj'),
  ('UChIZGfcnjHI0DG4nweWEduw', 'TechSource', 'https://yt3.ggpht.com/ytc/AIdro_nNPk5oN9DCGwwK82MXb2HdbhjZ_Udhdoapdq_30IgFoA=s240-c-k-c0x00ffffff-no-rj'),
  ('UCQX_MZRCaluNKxkywkLEgfA', 'Date un Vlog', 'https://yt3.ggpht.com/SSwjoANvuIj6vwUl8KDoeZ13WJTkqPbg2dmaVjurBwbcsWWyaBeupnNWaZk6owVkLnJ31gU1Cw=s240-c-k-c0x00ffffff-no-rj'),
  ('UCto7D1L-MiRoOziCXK9uT5Q', 'Let''s Game It Out', 'https://yt3.ggpht.com/ytc/AIdro_nRBG_p61vExRtIGDam4OcTadOi1xwsoZX9sImEJk9f76Y=s240-c-k-c0x00ffffff-no-rj'),
  ('UCdqp0KK_Io7TwK5cJMBvB0Q', 'WhistlinDiesel', 'https://yt3.ggpht.com/0Yzi87lZa_XLsbkrJOC1YRIOS6NWeE9NHO3n8awdpkpLXVApsS2IHCo8D5l8crmpTvZyCYsiAWw=s240-c-k-c0x00ffffff-no-rj'),
  ('UC76hs2bdrebFYvdR-I8bwyw', 'vicesat', 'https://yt3.ggpht.com/ytc/AIdro_nVfXXylpCndbcRsvNxi3XIIUpyrAgI5wsE3vgYZTaC2EU=s240-c-k-c0x00ffffff-no-rj'),
  ('UChBTitDA-6Djchbf265srCA', 'GordoFriki', 'https://yt3.ggpht.com/mWilPCixw0epF4dlpfWcmHnabm6Xb2DZYskw1GvUK67E6lySVHuj6a7WKod3EqtoPqXVaFYUI5k=s240-c-k-c0x00ffffff-no-rj'),
  ('UCKvoBRFqMNqvuSvFBiNadgw', 'IlloJuan', 'https://yt3.ggpht.com/VO3yNFNW_k0E4Wn7cLZUQeyweDvStR9Q_8lNgGFSDJRsq5qEJhDCacmP4Yqp4IDRka-ivLFO=s240-c-k-c0x00ffffff-no-rj'),
  ('UC0N6ZYT8Q9bdQkGrgl9g9Ug', 'Pinwin', 'https://yt3.ggpht.com/WqPywI5cKnI1wt7qTrO3GPlKKDvqizmpNcc9c_gpEHGNgv6TZlHS3QLDcQA8vbQAy8oZI5Qz6Q=s240-c-k-c0x00ffffff-no-rj'),
  ('UCnxubBCPlg0hHdZw_UehrTw', 'Rincón de Varo - Hardware & PC Gaming', 'https://yt3.ggpht.com/ytc/AIdro_kIs2owMY86gIEVSwzUvDM3XpuzfVAe1K_P3acR9fwlyN6_=s240-c-k-c0x00ffffff-no-rj'),
  ('UCeHLJ4KCTC9GT5afsl9DY7A', 'Jorge Marfil', 'https://yt3.ggpht.com/8ZYvGyC7Si6hjafqAkW91zMpqK8yveqtBXirBSL24T5O5nk8hg_N1qMwXyhhtvKphY6W0kaINQ=s240-c-k-c0x00ffffff-no-rj'),
  ('UC7XQcDCPNGjNxy9HeFkqMsg', 'Pol Bertran', 'https://yt3.ggpht.com/9qR665_6QZwyQprE_CPsAvz6teqiVBt3HaTyIXniYF1r1zPGYNhfRA9D0tTN5gt_dIpuYi2O=s240-c-k-c0x00ffffff-no-rj')
on conflict (channel_id) do nothing;

-- The channel list replaces this topic. Copy the row before deleting it.
create table if not exists public._backup_20261207_topic_preferences as
  select * from public.topic_preferences where label = 'YouTubers y Streamers seguidos';
alter table public._backup_20261207_topic_preferences enable row level security;
revoke all on table public._backup_20261207_topic_preferences from anon, authenticated;
grant all on table public._backup_20261207_topic_preferences to service_role;

delete from public.topic_preferences where label = 'YouTubers y Streamers seguidos';
