-- CreateTable
CREATE TABLE "roster_invites" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3),
    "invitedById" TEXT,

    CONSTRAINT "roster_invites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roster_invites_email_key" ON "roster_invites"("email");

-- CreateIndex
CREATE INDEX "roster_invites_claimedAt_idx" ON "roster_invites"("claimedAt");

-- AddForeignKey
ALTER TABLE "roster_invites" ADD CONSTRAINT "roster_invites_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "user_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
