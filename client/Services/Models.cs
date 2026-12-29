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
    Contact Contact,
    string? EquipmentBackground = null, // optional picture band for Equipment & Apps
    string? Hero = null,                // optional photo behind the home title
    string? AboutPhoto = null,          // first photo in server/media/home/about/, if any
    Link? AboutLink = null);            // optional button under that photo

public record Link(string Label, string Url);

public record ResumeRole(string Title, string Dates, List<string> Bullets);

public record ResumeEntry(string Org, string Location, List<ResumeRole> Roles);

public record Accolade(string Title, string Dates);

public record SkillGroup(string Label, List<string> Items);

public record Resume(
    string Pdf,
    List<ResumeEntry> Education,
    List<ResumeEntry> Experience,
    List<Accolade> Accolades,
    List<ResumeEntry> Leadership,
    List<SkillGroup> Skills);

public record Contact(string Email, string Phone, List<Social>? Socials = null);

// platform: "instagram", "tiktok" or "linkedin" (picks the logo)
public record Social(string Platform, string Url);

// Type is "image", "video" or "tiktok". VideoId is set for TikTok links the server could resolve.
public record MediaItem(string Type, string Url, string Alt, string? VideoId = null);

// Theme is optional, e.g. "asphalt" for a dark section.
// Text is optional: paragraphs shown on the right, with the section's pictures on the left.
public record Section(string Id, string Label, string Kind, List<MediaItem> Items, string? Theme = null, List<string>? Text = null);

public record WorkTab(
    string Slug,
    string Label,
    string Title,
    string Role,
    string Summary,
    string Accent,
    bool ComingSoon,
    List<Section> Sections,
    string? Hero); // optional background photo behind the title
