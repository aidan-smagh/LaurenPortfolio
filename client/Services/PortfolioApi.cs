using System.Net;
using System.Net.Http.Json;

namespace Client.Services;

/// <summary>Talks to the Express backend that serves this app.</summary>
public class PortfolioApi
{
    private readonly HttpClient _http;
    private NavInfo? _nav;

    public PortfolioApi(HttpClient http) => _http = http;

    public async Task<NavInfo> GetNavAsync() =>
        _nav ??= (await _http.GetFromJsonAsync<NavInfo>("api/nav.json"))!;

    public async Task<HomeContent> GetHomeAsync() =>
        (await _http.GetFromJsonAsync<HomeContent>("api/home.json"))!;

    /// <summary>Returns null when the tab doesn't exist.</summary>
    public async Task<WorkTab?> GetTabAsync(string slug)
    {
        var res = await _http.GetAsync($"api/tabs/{Uri.EscapeDataString(slug)}.json");
        if (res.StatusCode == HttpStatusCode.NotFound) return null;
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadFromJsonAsync<WorkTab>();
    }
}
