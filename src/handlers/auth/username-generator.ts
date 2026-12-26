const USERNAME_PATTERN = /^[a-z0-9_-]{3,20}$/;
const MAX_USERNAME_LENGTH = 20;

function formatCandidate(value: string): string | undefined {
  const username = value
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, MAX_USERNAME_LENGTH)
    .replace(/_+$/, "");

  return USERNAME_PATTERN.test(username) ? username : undefined;
}

export function generateUsernameCandidates(name: string): string[] {
  const words =
    name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .match(/[a-z0-9]+/g) ?? [];
  const firstName = words[0] ?? "user";
  const lastName = words.length > 1 ? words[words.length - 1] : "";
  const middleInitials =
    words.length > 2
      ? words
          .slice(1, -1)
          .slice(0, MAX_USERNAME_LENGTH)
          .map((word) => word[0])
          .join("")
      : "";
  const candidates = new Set<string>();
  const add = (value: string) => {
    const candidate = formatCandidate(value);
    if (candidate) candidates.add(candidate);
  };

  if (!lastName) {
    add(firstName);
    for (let length = firstName.length - 1; length >= 3; length--) {
      add(firstName.slice(0, length));
    }
  } else {
    add(`${firstName}${lastName}`);
    add(`${firstName}_${lastName}`);
    add(`${firstName}_${lastName[0]}`);
    add(`${firstName[0]}_${lastName}`);

    if (middleInitials) {
      add(`${firstName}${middleInitials}${lastName}`);
      add(`${firstName}_${middleInitials}_${lastName}`);
    }

    for (let length = 2; length < lastName.length; length++) {
      add(`${firstName}_${lastName.slice(0, length)}`);
    }

    for (let length = 2; length < firstName.length; length++) {
      add(`${firstName.slice(0, length)}_${lastName}`);
    }

    for (
      let firstLength = firstName.length - 1;
      firstLength >= 1;
      firstLength--
    ) {
      for (
        let lastLength = lastName.length - 1;
        lastLength >= 1;
        lastLength--
      ) {
        add(
          `${firstName.slice(0, firstLength)}_${lastName.slice(0, lastLength)}`,
        );
      }
    }

    add(`${firstName}${lastName[0]}`);
    add(`${firstName[0]}${lastName}`);

    for (let length = 2; length < lastName.length; length++) {
      add(`${firstName}${lastName.slice(0, length)}`);
    }

    for (let length = 2; length < firstName.length; length++) {
      add(`${firstName.slice(0, length)}${lastName}`);
    }
  }

  if (candidates.size === 0) {
    candidates.add("user");
  }

  return [...candidates];
}

export function usernameWithSuffix(base: string, suffix: number): string {
  const digits = String(suffix);
  return `${base.slice(0, MAX_USERNAME_LENGTH - digits.length)}${digits}`;
}
