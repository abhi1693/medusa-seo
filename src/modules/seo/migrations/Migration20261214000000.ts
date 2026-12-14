import { Migration } from "@medusajs/framework/mikro-orm/migrations"
export class Migration20261214000000 extends Migration {
  async up() {
    this.addSql(`create table seo_revision (
 id text primary key default gen_random_uuid()::text,updated_at timestamptz not null default now(), deleted_at timestamptz null,scope text not null, key text not null, version integer not null check (version > 0),
 published boolean not null, fields jsonb not null, actor text not null, created_at timestamptz not null default now(),
 unique(scope,key,version))`)
    this.addSql(
      "create index seo_live on seo_revision(scope,key,version desc) where published"
    )
  }
  async down() {
    this.addSql("drop table seo_revision")
  }
}
