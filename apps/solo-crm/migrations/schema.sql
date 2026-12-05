create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" integer not null, "image" text, "createdAt" date not null, "updatedAt" date not null);

create table "session" ("id" text not null primary key, "expiresAt" date not null, "token" text not null unique, "createdAt" date not null, "updatedAt" date not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);

create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" date, "refreshTokenExpiresAt" date, "scope" text, "password" text, "createdAt" date not null, "updatedAt" date not null);

create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" date not null, "createdAt" date not null, "updatedAt" date not null);

create table "crmCompany" ("id" text not null primary key, "scopeId" text not null, "name" text not null, "description" text, "domain" text, "industry" text, "website" text, "phone" text, "ownerUserId" text references "user" ("id") on delete set null, "version" integer, "createdAt" date not null, "updatedAt" date not null);

create table "crmContact" ("id" text not null primary key, "scopeId" text not null, "firstName" text, "lastName" text, "email" text, "phone" text, "jobTitle" text, "description" text, "lifecycleStage" text not null, "ownerUserId" text references "user" ("id") on delete set null, "linkedUserId" text references "user" ("id") on delete set null, "companyId" text references "crmCompany" ("id") on delete set null, "version" integer, "createdAt" date not null, "updatedAt" date not null);

create table "crmActivity" ("id" text not null primary key, "scopeId" text not null, "contactId" text references "crmContact" ("id") on delete cascade, "companyId" text references "crmCompany" ("id") on delete cascade, "type" text not null, "properties" text, "occurredAt" date not null, "actorUserId" text references "user" ("id") on delete set null, "createdAt" date not null);

create table "crmActivityRecord" ("id" text not null primary key, "scopeId" text not null, "type" text not null, "title" text not null, "description" text, "status" text, "dueAt" date, "completedAt" date, "occurredAt" date not null, "ownerUserId" text references "user" ("id") on delete set null, "contactId" text references "crmContact" ("id") on delete set null, "companyId" text references "crmCompany" ("id") on delete set null, "version" integer, "createdAt" date not null, "updatedAt" date not null);

create table "crmNote" ("id" text not null primary key, "scopeId" text not null, "contactId" text references "crmContact" ("id") on delete cascade, "companyId" text references "crmCompany" ("id") on delete cascade, "authorUserId" text references "user" ("id") on delete set null, "content" text not null, "version" integer, "createdAt" date not null, "updatedAt" date not null);

create index "session_userId_idx" on "session" ("userId");

create index "account_userId_idx" on "account" ("userId");

create index "verification_identifier_idx" on "verification" ("identifier");

create index "crmCompany_scopeId_idx" on "crmCompany" ("scopeId");

create index "crmCompany_domain_idx" on "crmCompany" ("domain");

create index "crmCompany_ownerUserId_idx" on "crmCompany" ("ownerUserId");

create index "crmContact_scopeId_idx" on "crmContact" ("scopeId");

create index "crmContact_email_idx" on "crmContact" ("email");

create index "crmContact_lifecycleStage_idx" on "crmContact" ("lifecycleStage");

create index "crmContact_ownerUserId_idx" on "crmContact" ("ownerUserId");

create index "crmContact_linkedUserId_idx" on "crmContact" ("linkedUserId");

create index "crmContact_companyId_idx" on "crmContact" ("companyId");

create index "crmActivity_scopeId_idx" on "crmActivity" ("scopeId");

create index "crmActivity_contactId_idx" on "crmActivity" ("contactId");

create index "crmActivity_companyId_idx" on "crmActivity" ("companyId");

create index "crmActivity_type_idx" on "crmActivity" ("type");

create index "crmActivityRecord_scopeId_idx" on "crmActivityRecord" ("scopeId");

create index "crmActivityRecord_type_idx" on "crmActivityRecord" ("type");

create index "crmActivityRecord_status_idx" on "crmActivityRecord" ("status");

create index "crmActivityRecord_ownerUserId_idx" on "crmActivityRecord" ("ownerUserId");

create index "crmActivityRecord_contactId_idx" on "crmActivityRecord" ("contactId");

create index "crmActivityRecord_companyId_idx" on "crmActivityRecord" ("companyId");

create index "crmNote_scopeId_idx" on "crmNote" ("scopeId");

create index "crmNote_contactId_idx" on "crmNote" ("contactId");

create index "crmNote_companyId_idx" on "crmNote" ("companyId");

create index "crmCompany_scopeId_domain_idx" on "crmCompany" ("scopeId", "domain");

create index "crmContact_scopeId_email_idx" on "crmContact" ("scopeId", "email");

create index "crmContact_scopeId_linkedUserId_idx" on "crmContact" ("scopeId", "linkedUserId");

create index "crmActivity_contactId_occurredAt_idx" on "crmActivity" ("contactId", "occurredAt");

create index "crmActivity_companyId_occurredAt_idx" on "crmActivity" ("companyId", "occurredAt");

create index "crmActivityRecord_contactId_occurredAt_idx" on "crmActivityRecord" ("contactId", "occurredAt");

create index "crmActivityRecord_companyId_occurredAt_idx" on "crmActivityRecord" ("companyId", "occurredAt");

create index "crmNote_contactId_createdAt_idx" on "crmNote" ("contactId", "createdAt");

create index "crmNote_companyId_createdAt_idx" on "crmNote" ("companyId", "createdAt");