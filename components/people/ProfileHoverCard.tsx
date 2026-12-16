"use client";

import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import * as HoverCard from "@radix-ui/react-hover-card";
import { GraduationCap, MapPin } from "@razzui/ui/icons";
import { Avatar, type AvatarAnimate, type AvatarSize, type AvatarVariant } from "@razzui/ui/people/Avatar";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { HOVER_CARD_CLOSE_DELAY, HOVER_CARD_OPEN_DELAY, hoverCardSurface } from "@razzui/ui/overlays/HoverCard";
import { portalTargetFor } from "@razzui/ui/overlays/Popover";
import { Badge } from "@razzui/ui/feedback/Badge";
import { faceProps, useAccountFace } from "@/lib/account/AccountFaces";
import { cn } from "@razzui/ui/lib/utils";

/* A link to a person, which the research pages use too. */
export const personLink = "person-link text-foreground no-underline hover:text-accent hover:no-underline";

/* A person's card, shown when their name or avatar has been hovered for a second, or focused: avatar, name and handle, role, a line of bio, and affiliation and place. Axya has no following and no counts, so the card has neither; it is who the person is, nothing to act on. The same popover surface and corner as every floating surface. */

/* A person's face: Avatar with their saved account face, found by `account` (a handle, address, or name; the name by default). A host's own `src` or `variant` wins over it. */
export function PersonFace({ account, src, variant, ...props }: ComponentProps<typeof Avatar> & { account?: string }) {
  const saved = useAccountFace(account ?? props.name);
  return <Avatar {...props} {...faceProps(saved, { src, variant })} />;
}

export type Profile = {
  name: string;
  handle: string;
  initials?: string;
  bio?: string;
  affiliation?: string;
  location?: string;
  role?: "maintainer" | "contributor" | "admin";
  /* Kept for callers that still pass them; Axya has no counts and no following, so the card shows neither. */
  stats?: { contributions: number; solved: number; followers: number };
  following?: boolean;
};

export function ProfileHoverCard({
  profile,
  children,
}: {
  profile: Profile;
  children: ReactNode;
}) {
  const trigger = useRef<HTMLAnchorElement>(null);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  return (
    <HoverCard.Root
      openDelay={HOVER_CARD_OPEN_DELAY}
      closeDelay={HOVER_CARD_CLOSE_DELAY}
      onOpenChange={(open) => {
        if (open) setContainer(portalTargetFor(trigger.current));
      }}
    >
      <HoverCard.Trigger asChild ref={trigger}>{children}</HoverCard.Trigger>
      <HoverCard.Portal container={container ?? undefined}>
        <HoverCard.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className={cn("z-100 w-72 p-4", hoverCardSurface)}
        >
          <div className="flex items-start gap-3">
            <PersonFace account={profile.handle} name={profile.name} initials={profile.initials} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="flex min-w-0 items-center gap-2 type-base font-semibold">
                <Clamp className="shrink">{profile.name}</Clamp>
                {profile.role && (
                  <Badge
                    tone={profile.role === "contributor" ? "neutral" : "accent"}
                  >
                    {profile.role[0].toUpperCase() + profile.role.slice(1)}
                  </Badge>
                )}
              </p>
              <p className="muted type-tiny">@{profile.handle}</p>
            </div>
          </div>
          {profile.bio && <p className="mt-3 type-small">{profile.bio}</p>}
          {(profile.affiliation || profile.location) && (
            <p className="muted mt-2 flex flex-wrap gap-x-3 type-tiny">
              {profile.affiliation && (
                <span className="inline-flex items-center gap-1">
                  <GraduationCap className="size-3.5" aria-hidden="true" />
                  {profile.affiliation}
                </span>
              )}
              {profile.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" aria-hidden="true" />
                  {profile.location}
                </span>
              )}
            </p>
          )}
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

/* Avatar and name share one trigger, so moving between them does not close the profile card. `mention` is for a name inside running text: it reads as @Name in the accent on a faint tint, so a reader can tell it is a person and not a word. */
export function PersonLink({
  profile,
  avatar,
  mention = false,
  src,
  variant,
  animate,
  className,
}: {
  profile: Profile;
  avatar?: AvatarSize;
  mention?: boolean;
  /* The face beside the name, over the saved one; see PersonFace. */
  src?: string;
  variant?: AvatarVariant;
  animate?: AvatarAnimate;
  className?: string;
}) {
  return (
    <ProfileHoverCard profile={profile}>
      <a
        href={`#u-${profile.handle}`}
        className={cn(
          mention ? "py-0 px-[3px] rounded-(--radius-inset) bg-[color-mix(in_oklch,var(--accent)_12%,transparent)] text-accent! font-medium no-underline transition-[background-color] duration-(--motion-control-duration) ease-[ease] hover:bg-[color-mix(in_oklch,var(--accent)_20%,transparent)] data-[state=open]:bg-[color-mix(in_oklch,var(--accent)_20%,transparent)] light:text-[color-mix(in_oklch,var(--accent)_80%,var(--foreground))]!" : `type-small font-medium ${personLink}`,
          avatar && "inline-flex min-w-0 items-center gap-2",
          className,
        )}
      >
        {avatar && <PersonFace account={profile.handle} name={profile.name} initials={profile.initials} size={avatar} src={src} variant={variant} animate={animate} aria-hidden="true" />}
        {/* Beside an avatar the name is one Clamp line; alone it stays inline, so a mention sits in its sentence. */}
        {avatar ? (
          <Clamp>
            {mention && <span className="opacity-75">@</span>}
            {profile.name}
          </Clamp>
        ) : (
          <span>
            {mention && <span className="opacity-75">@</span>}
            {profile.name}
          </span>
        )}
      </a>
    </ProfileHoverCard>
  );
}

/* A face that opens its person's card: the avatar as a link to the profile, named for assistive technology, with the same one-second hover. */
export function PersonAvatar({
  profile,
  size = "md",
  presence,
  src,
  variant,
  animate,
  className,
}: {
  profile: Profile;
  size?: AvatarSize;
  presence?: "online" | "away";
  /* The face, over the saved one; see PersonFace. */
  src?: string;
  variant?: AvatarVariant;
  animate?: AvatarAnimate;
  className?: string;
}) {
  return (
    <ProfileHoverCard profile={profile}>
      <a href={`#u-${profile.handle}`} aria-label={profile.name} className={cn("person-avatar inline-flex rounded-full", className)}>
        <PersonFace account={profile.handle} name={profile.name} initials={profile.initials} size={size} presence={presence} src={src} variant={variant} animate={animate} aria-hidden="true" role={undefined} />
      </a>
    </ProfileHoverCard>
  );
}
