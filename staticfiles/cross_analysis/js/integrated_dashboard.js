
(function () {
  "use strict";

  let charts = [];

  const $ = id => document.getElementById(id);
  const number = v => Number(v || 0);
  const sum = (arr, key) =>
    arr.reduce((s, x) => s + number(x[key]), 0);

  const colors = {
    blue: "#3985F6",
    green: "#12B886",
    orange: "#F59E0B",
    red: "#EF5350",
    purple: "#9171F8",
    cyan: "#18A7B5"
  };

  const baseOptions = {
    chart: {
      height: 330,
      toolbar: { show: true },
      animations: { enabled: true, speed: 700 },
      background: "transparent"
    },
    dataLabels: { enabled: false },
    stroke: { width: 3, curve: "smooth" },
    grid: {
      borderColor: "#E8EDF5",
      strokeDashArray: 4
    },
    legend: {
      show: true,
      position: "bottom",
      onItemClick: { toggleDataSeries: true }
    },
    tooltip: { theme: "dark" }
  };

  function render(id, options) {
    if ($(id)) {
      const chart = new ApexCharts($(id), {
        ...baseOptions,
        ...options,
        chart: {
          ...baseOptions.chart,
          ...(options.chart || {})
        }
      });

      chart.render();
      charts.push(chart);
    }
  }

  function groupByGrid(records, metric) {
    const result = {};

    records.forEach(row => {
      const grid = row.grid || row.Grid || "Unmapped";

      if (!result[grid]) result[grid] = 0;

      result[grid] += number(row[metric]);
    });

    return result;
  }

  function gridMetrics(data) {
    const complaints = groupByGrid(
      data.complaints, "count"
    );

    const fiber = groupByGrid(
      data.fiber_cuts, "count"
    );

    const down = groupByGrid(
      data.down_cells, "count"
    );

    const zero = groupByGrid(
      data.zero_traffic, "count"
    );

    const grids = new Set([
      ...Object.keys(complaints),
      ...Object.keys(fiber),
      ...Object.keys(down),
      ...Object.keys(zero)
    ]);

    return [...grids].map(grid => ({
      grid,
      complaints: complaints[grid] || 0,
      fiber: fiber[grid] || 0,
      down: down[grid] || 0,
      zero: zero[grid] || 0
    }));
  }

  function renderAvailability(data) {
    const monthly = data.availability_monthly || [];

    const availability = monthly.map(x =>
      number(x.availability)
    );

    const ls = monthly.map(x =>
      number(x.load_shedding)
    );

    $("availabilityKpi").textContent =
      (data.summary?.availability ?? "--") + "%";

    $("lsKpi").textContent =
      data.summary?.load_shedding ?? "--";

    render("availabilityLsChart", {
      chart: { type: "line", height: 360 },
      series: [
        {
          name: "Availability %",
          type: "line",
          data: availability
        },
        {
          name: "Load Shedding",
          type: "column",
          data: ls
        }
      ],
      xaxis: {
        categories: monthly.map(x => x.month)
      },
      yaxis: [
        {
          title: { text: "Availability %" },
          min: 0,
          max: 100
        },
        {
          opposite: true,
          title: { text: "Load Shedding" }
        }
      ],
      colors: [colors.blue, colors.orange],
      plotOptions: {
        bar: { columnWidth: "35%", borderRadius: 5 }
      }
    });
  }

  function renderBasics(data) {
    const rows = data.three_basics || [];

    render("basicsChart", {
      chart: { type: "bar", height: 350 },
      series: [
        {
          name: "Down Cells",
          data: rows.map(x => number(x.down_cells))
        },
        {
          name: "Zero Traffic",
          data: rows.map(x => number(x.zero_traffic))
        },
        {
          name: "Complaints",
          data: rows.map(x => number(x.complaints))
        }
      ],
      xaxis: {
        categories: rows.map(x => x.team)
      },
      colors: [colors.red, colors.orange, colors.purple],
      plotOptions: {
        bar: {
          horizontal: true,
          borderRadius: 5
        }
      }
    });
  }

  function renderCellIssues(data) {
    const rows = gridMetrics(data);

    render("cellIssuesChart", {
      chart: { type: "bar", height: 360 },
      series: [
        {
          name: "Down Cells",
          data: rows.map(x => x.down)
        },
        {
          name: "Zero Traffic",
          data: rows.map(x => x.zero)
        }
      ],
      xaxis: {
        categories: rows.map(x => x.grid)
      },
      colors: [colors.red, colors.orange],
      plotOptions: {
        bar: {
          horizontal: true,
          borderRadius: 4
        }
      }
    });
  }

  function renderComplaintFiber(data) {
    const rows = gridMetrics(data);

    render("complaintFiberChart", {
      chart: { type: "line", height: 380 },
      series: [
        {
          name: "Customer Complaints",
          type: "column",
          data: rows.map(x => x.complaints)
        },
        {
          name: "Fiber Cuts",
          type: "column",
          data: rows.map(x => x.fiber)
        },
        {
          name: "Combined Events",
          type: "line",
          data: rows.map(x => x.complaints + x.fiber)
        }
      ],
      xaxis: {
        categories: rows.map(x => x.grid)
      },
      colors: [colors.blue, colors.orange, colors.red],
      plotOptions: {
        bar: {
          columnWidth: "45%",
          borderRadius: 4
        }
      }
    });
  }

  function renderGridQuality(data) {
    const rows = gridMetrics(data);

    const availability = data.grid_performance || [];
    const lookup = Object.fromEntries(
      availability.map(x => [x.grid, number(x.availability)])
    );

    render("gridQualityChart", {
      chart: { type: "scatter", height: 360 },
      series: [{
        name: "Grid",
        data: rows.map(x => ({
          x: lookup[x.grid] ?? 0,
          y: x.complaints,
          grid: x.grid
        }))
      }],
      xaxis: {
        title: { text: "Availability %" },
        min: 0,
        max: 100
      },
      yaxis: {
        title: { text: "Complaints" }
      },
      colors: [colors.cyan],
      markers: { size: 8 }
    });
  }

  function renderRanking(data) {
    const rows = gridMetrics(data);

    const scores = rows.map(x => ({
      grid: x.grid,
      score:
        (x.complaints * 0.35) +
        (x.fiber * 0.30) +
        (x.down * 0.20) +
        (x.zero * 0.15)
    })).sort((a, b) => a.score - b.score);

    render("gridRankingChart", {
      chart: { type: "bar", height: 380 },
      series: [{
        name: "Issue Index (weighted)",
        data: scores.map(x => x.score)
      }],
      xaxis: {
        categories: scores.map(x => x.grid)
      },
      colors: [colors.blue],
      plotOptions: {
        bar: {
          horizontal: true,
          distributed: true,
          borderRadius: 5
        }
      }
    });
  }

  function renderRepeatIssues(data) {
    const rows = data.repeat_issues || [];

    render("repeatIssuesChart", {
      chart: { type: "bar", height: 350 },
      series: [
        {
          name: "Repeat Complaints",
          data: rows.map(x => number(x.repeat_complaints))
        },
        {
          name: "Recurring Fiber Cuts",
          data: rows.map(x => number(x.repeat_fiber_cuts))
        }
      ],
      xaxis: {
        categories: rows.map(x => x.grid)
      },
      colors: [colors.purple, colors.red],
      plotOptions: {
        bar: {
          horizontal: true,
          borderRadius: 5
        }
      }
    });
  }

  function updateKPIs(data) {
    $("downKpi").textContent = sum(data.down_cells || [], "count");
    $("zeroKpi").textContent = sum(data.zero_traffic || [], "count");
    $("complaintKpi").textContent = sum(data.complaints || [], "count");
    $("fiberKpi").textContent = sum(data.fiber_cuts || [], "count");
  }

  async function loadDashboard() {
    const response = await fetch(window.CROSS_DATA_URL);

    if (!response.ok) {
      throw new Error("Dashboard data could not be loaded");
    }

    const data = await response.json();

    charts.forEach(chart => chart.destroy());
    charts = [];

    updateKPIs(data);
    renderAvailability(data);
    renderBasics(data);
    renderCellIssues(data);
    renderComplaintFiber(data);
    renderGridQuality(data);
    renderRanking(data);
    renderRepeatIssues(data);
  }

  $("periodFilter")?.addEventListener("change", loadDashboard);

  loadDashboard().catch(error => {
    console.error(error);
    document.querySelector(".integrated-dashboard")
      ?.insertAdjacentHTML(
        "beforeend",
        '<p class="dashboard-error">Dashboard data could not be loaded.</p>'
      );
  });

})();
