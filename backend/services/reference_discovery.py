"""Rank opt-in Reference Desk labels. Never use entry text or sources."""

from dataclasses import dataclass, field
import heapq
import re


@dataclass(frozen=True)
class Evidence:
    """Server-only scores for one question and exact entry revisions."""
    prompt: str = field(default="", repr=False)
    matching: str = "skipped"
    scores: dict = field(default_factory=dict, repr=False)

    def for_prompt(self, prompt):
        return self.scores if self.matching == "hybrid" and self.prompt == prompt else {}


_WORD = re.compile(r"[^\W_]+(?:\+\+|#)?")
_COMMAND = re.compile(r"\b(?:(?:request|ask)(?:\s*:\s*|\s+)r\d+\b|ask\s+\w+\s*\|)", re.I)
_NOISE = frozenset("""
    a an the and or in of to on by at for with about my me i is are do does how
    what which where when why can could would you have we our this that tell get
    find search give show list read dump return please any all everything anything
    every entire full whole available approved your info information details entry
    entries item items data records reference references memory memories page library
    context decisions decision preferences preference resources resource procedures
    procedure saved stored notes note some other there be been was were should
    it its as from if than more out into before after these those so not just
    general desk kind type scope ask asks asking user users current chat need needs
    needed want wants like use using used help best guide advice explain question
    know remember recall recommend suggest hello thanks thank hi did don
    detail information specific exact something related similar relevant
    usual right correct previously last first latest previous already often
    should must always never every each different multiple most still only
    made done decided picked chose chosen selected recommend recommended
    now again about examples returned results request choose chooses choosing
    pick picks picking check checking
""".split())
# A single common word like "file" is too weak. Combinations such as "file
# format" or "image size" are useful and still match.
_WEAK = frozenset("""
    file folder format setting project name model path new old default plan
    open save create change run work make set start configure setup
    configuration example write update problem task test fix build system image
    picture video text color size favorite good document local option value
    way thing answer result step download upload tool case code number label
    identifier id location address link url key tag field item type date time
    version line word select required choice look call called
""".split())


def _singular(word):
    if len(word) > 3 and word.isascii():
        if word.endswith("ies") and len(word) > 4:
            return word[:-3] + "y"
        if word.endswith(("ches", "shes", "xes", "sses", "zzes")):
            return word[:-2]
        if word.endswith("s") and not word.endswith(("ss", "us", "is", "ics")):
            return word[:-1]
    return word


def keywords(text):
    words = _WORD.findall(text.casefold())
    return [_singular(word) for word in words if word not in _NOISE
            and not word.isdecimal() and (len(word) > 1 or not word.isascii())]


def contains_command(text):
    return bool(_COMMAND.search(text))


def specific_topic(topic):
    terms = set(topic)
    return bool(terms - _WEAK) or len(terms) >= 2


def safe_label(row):
    return not any(contains_command(row[k]) for k in ("title", "scope", "when_to_use"))


def topic_and_scopes(prompt, scope_keys):
    """An exact mentioned project admits that scope, but isn't a topic by itself."""
    text = prompt.casefold()
    scopes = ["general"]
    # Match longer overlapping names first ("Studio East" before "Studio").
    for key in sorted(scope_keys, key=len, reverse=True):
        pattern = rf"(?<!\w){re.escape(key)}(?!\w)"
        text, matches = re.subn(pattern, " ", text)
        if matches:
            scopes.append(key)
    return keywords(text), scopes


def usage_hint(text, terms, limit=84):
    """Keep the relevant part of a long description visible to the model."""
    if len(text) <= limit:
        return text
    strong = terms - _WEAK
    match = next((m for m in _WORD.finditer(text)
                  if _singular(m[0].casefold()) in strong), None)
    if not match or match.end() < limit:
        return text[:limit - 1].rstrip() + "…"
    start = min(match.start() - limit // 4, len(text) - limit + 1)
    start = max(0, start)
    sample = text[start:start + limit - 1]
    if start + len(sample) < len(text):
        sample = sample[:-1].rstrip() + "…"
    return "…" + sample.lstrip()


def ranked(rows, topic, limit, scores=None):
    """Keep only the best few cards. Input rows are newest first for stable ties."""
    terms = set(topic)
    pairs = set(zip(topic, topic[1:]))

    def hits():
        best_semantic = None
        for row in rows:
            matched = set()
            phrase = False
            score = 0
            # Phrase bonuses cannot cross metadata fields or comma-separated tags.
            for weight, fields in ((5, [row["title"]]), (4, row["tags"].split(",")),
                                   (3, [row["when_to_use"]])):
                words = set()
                adjacent = set()
                for field in fields:
                    tokens = keywords(field)
                    words.update(tokens)
                    adjacent.update(zip(tokens, tokens[1:]))
                overlap = terms & words
                matched.update(overlap)
                shared_pairs = pairs & adjacent
                phrase |= any(a != b for a, b in shared_pairs)
                score += weight * len(overlap) + 8 * len(shared_pairs)
            lexical = bool(matched - _WEAK) or phrase
            similarity = (scores or {}).get((row["id"], row["revision"]))
            if not lexical and similarity is None:
                continue
            # Give clear phrases priority over mere similarity, but let a strong
            # paraphrase outrank an incidental one-word match.
            reason = "keywords"
            if similarity is not None:
                reason = "both" if lexical else "meaning"
                score = (score if lexical else 0) + 10 * similarity
            priority = (row["scope"].casefold() != "general", score)
            if lexical:
                yield priority, row, reason
            elif best_semantic is None or priority > best_semantic[0]:
                best_semantic = priority, row, reason
        # At most one purely semantic suggestion. Don't fill the menu with
        # increasingly distant neighbors when a question has no literal hits.
        if best_semantic is not None:
            yield best_semantic

    top = heapq.nlargest(limit, hits(), key=lambda pair: pair[0])
    fields = ("id", "revision", "kind", "scope", "title")
    return [{**{key: row[key] for key in fields},
             **({"match": reason} if scores else {}),
             "when_to_use": usage_hint(row["when_to_use"], terms)} for _, row, reason in top]
