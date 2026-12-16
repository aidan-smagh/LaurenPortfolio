namespace Client.Services;

// Shapes returned by the Express API (server/server.js).

public record NavTab(string Slug, string Label);

public record NavInfo(string Name, List<NavTab> Tabs);

public record ListItem(string Name, string Detail);

public record HomeContent(
    string Name,
    List<string> About,
    List<ListItem> Equipment,
    List<ListItem> Apps,
    Resume Resume,
    Contact Contact);

public record ResumeRole(string Title, string Dates, List<string> Bullets);

public record ResumeEntry(string Org, string Location, List<ResumeRole> Roles);

public record SkillGroup(string Label, List<string> Items);

public record Resume(
    string Pdf,
    List<ResumeEntry> Education,
    List<ResumeEntry> Experience,
    List<ResumeEntry> Leadership,
    List<SkillGroup> Skills);

public record Contact(string Email, string Phone);

public record MediaItem(string Type, string Url, string Alt);

public record Section(string Id, string Label, string Kind, List<MediaItem> Items);

public record WorkTab(
    string Slug,
    string Label,
    string Title,
    string Role,
    string Summary,
    string Accent,
    bool ComingSoon,
    List<Section> Sections);
