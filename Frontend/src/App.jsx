
import { useEffect, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import api from "./api";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  LineChart,
  Line,
} from "recharts";

import "./App.css";

function App() {
  const [file, setFile] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Ready");
  const [salesRecords, setSalesRecords] = useState([]);

  // Upload history states
  const [historySearch, setHistorySearch] = useState("");
  const [uploadHistory, setUploadHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  // Date filter states
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Fetch upload history
  const fetchUploadHistory = async () => {
    setHistoryLoading(true);
    setHistoryError("");

    try {
      const response = await api.get("/upload-history");
      setUploadHistory(response.data || []);
    } catch (err) {
      console.error("Upload history error:", err);
      setHistoryError("Unable to load upload history.");
    } finally {
      setHistoryLoading(false);
    }
  };

  // Delete upload history
  const handleDeleteHistory = async (uploadId) => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this upload history and its sales records?"
    );

    if (!confirmDelete) return;

    try {
      await api.delete(`/upload-history/${uploadId}`);

      alert("Upload history deleted successfully!");

      await fetchUploadHistory();
    } catch (err) {
      console.error("Delete history error:", err);

      alert(
        err.response?.data?.detail ||
        "Unable to delete upload history."
      );
    }
  };

  // Load upload history when page opens
  useEffect(() => {
    fetchUploadHistory();
  }, []);

  // Filter upload history by filename
  const filteredHistory = uploadHistory.filter((record) =>
    (record.filename || "")
      .toLowerCase()
      .includes(historySearch.toLowerCase())
  );

  // Filter sales records by selected dates
  const filteredSalesRecords = salesRecords.filter((record) => {
    const matchesStartDate =
      !startDate || record.date >= startDate;

    const matchesEndDate =
      !endDate || record.date <= endDate;

    return matchesStartDate && matchesEndDate;
  });

  // Upload and analyze CSV file
  const handleUpload = async () => {
    if (!file) {
      setError("Please select a CSV file.");
      return;
    }

    setLoading(true);
    setError("");
    setAnalytics(null);
    setSalesRecords([]);
    setStartDate("");
    setEndDate("");
    setStatus("Processing");

    try {
      // Save CSV data into PostgreSQL
      const uploadFormData = new FormData();
      uploadFormData.append("file", file);

      await api.post("/upload-csv", uploadFormData);

      // Analyze CSV data
      const analyticsFormData = new FormData();
      analyticsFormData.append("file", file);

      const response = await api.post(
        "/sales-analytics",
        analyticsFormData
      );

      setSalesRecords(response.data.sales_records || []);
      setAnalytics(response.data);
setStatus("Success");
      await fetchUploadHistory();

      setFile(null);
    } catch (err) {
      console.error("Upload error:", err);

      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Unable to process CSV file."
      );

      setStatus("Error");

      await fetchUploadHistory();
    } finally {
      setLoading(false);
    }
  };

  // Calculate total revenue
  const totalRevenue = filteredSalesRecords.reduce(
    (total, record) =>
      total + Number(record.revenue || 0),
    0
  );

  // Calculate total cost
  const totalCost = filteredSalesRecords.reduce(
    (total, record) =>
      total + Number(record.total_cost || 0),
    0
  );

  // Calculate total profit
  const totalProfit = filteredSalesRecords.reduce(
    (total, record) =>
      total + Number(record.profit || 0),
    0
  );

  // Calculate products sold
  const totalProductsSold = filteredSalesRecords.reduce(
    (total, record) =>
      total + Number(record.quantity || 0),
    0
  );

  // Calculate transactions
  const totalTransactions = filteredSalesRecords.length;

  // Calculate average transaction value
  const averageTransactionValue =
    totalTransactions > 0
      ? totalRevenue / totalTransactions
      : 0;

  // Find best-selling product
  const productSales = Object.values(
    filteredSalesRecords.reduce((result, record) => {
      const product = record.product;

      if (!result[product]) {
        result[product] = {
          product,
          quantity: 0,
        };
      }

      result[product].quantity += Number(
        record.quantity || 0
      );

      return result;
    }, {})
  );

  const bestSellingProduct =
    productSales.length > 0
      ? productSales.reduce((best, current) =>
        current.quantity > best.quantity
          ? current
          : best
      )
      : null;

  // Prepare category chart data
  const categoryData = Object.values(
    filteredSalesRecords.reduce((result, record) => {
      const category = record.category;

      if (!result[category]) {
        result[category] = {
          category,
          revenue: 0,
          profit: 0,
        };
      }

      result[category].revenue += Number(
        record.revenue || 0
      );

      result[category].profit += Number(
        record.profit || 0
      );

      return result;
    }, {})
  );

  // Find highest revenue category
  const highestRevenueCategory =
    categoryData.length > 0
      ? categoryData.reduce((highest, current) =>
        current.revenue > highest.revenue
          ? current
          : highest
      )
      : null;

  // Prepare product chart data
  const productData = Object.values(
    filteredSalesRecords.reduce((result, record) => {
      const product = record.product;

      if (!result[product]) {
        result[product] = {
          product,
          revenue: 0,
        };
      }

      result[product].revenue += Number(
        record.revenue || 0
      );

      return result;
    }, {})
  );

  // Prepare date-wise revenue data
  const dateRevenueData = Object.values(
    filteredSalesRecords.reduce((result, record) => {
      if (!result[record.date]) {
        result[record.date] = {
          date: record.date,
          revenue: 0,
        };
      }

      result[record.date].revenue += Number(
        record.revenue || 0
      );

      return result;
    }, {})
  );

  // Clear date filters
  const clearDateFilters = () => {
    setStartDate("");
    setEndDate("");
  };

  // Format currency
  const formatCurrency = (value) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(Number(value || 0));

  // Format upload date
  const formatUploadDate = (date) => {
    if (!date) return "Not available";

    return new Date(date).toLocaleString("en-IN");
  };

  // Download CSV report
  const downloadReport = () => {
    if (filteredSalesRecords.length === 0) {
      setError("No sales records available to download.");
      return;
    }

    const csvData = [
      [
        "Date",
        "Product",
        "Category",
        "Quantity",
        "Price",
        "Cost",
        "Revenue",
        "Total Cost",
        "Profit",
      ],

      ...filteredSalesRecords.map((record) => [
        record.date,
        record.product,
        record.category,
        record.quantity,
        record.price,
        record.cost,
        record.revenue,
        record.total_cost,
        record.profit,
      ]),
    ];

    const csvContent = csvData
      .map((row) =>
        row
          .map((value) =>
            `"${String(value ?? "").replace(/"/g, '""')}"`
          )
          .join(",")
      )
      .join("\n");

    const blob = new Blob([csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "sales_report.csv";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);
  };

  // Download PDF report
  const downloadPDFReport = () => {
    if (filteredSalesRecords.length === 0) {
      setError("No sales records available for PDF download.");
      return;
    }

    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text("Business Analytics Report", 14, 20);

    doc.setFontSize(10);
    doc.text(
      `Generated on: ${new Date().toLocaleDateString("en-IN")}`,
      14,
      30
    );

    doc.setFontSize(12);
    doc.text(
      `Total Revenue: ${formatCurrency(totalRevenue)}`,
      14,
      45
    );

    doc.text(
      `Total Cost: ${formatCurrency(totalCost)}`,
      14,
      55
    );

    doc.text(
      `Total Profit: ${formatCurrency(totalProfit)}`,
      14,
      65
    );

    doc.text(`Products Sold: ${totalProductsSold}`, 14, 75);

    doc.text(
      `Total Transactions: ${totalTransactions}`,
      14,
      85
    );

    doc.text(
      `Average Transaction Value: ${formatCurrency(
        averageTransactionValue
      )}`,
      14,
      95
    );

    autoTable(doc, {
      startY: 105,

      head: [
        [
          "Date",
          "Product",
          "Category",
          "Qty",
          "Price",
          "Cost",
          "Revenue",
          "Profit",
        ],
      ],

      body: filteredSalesRecords.map((record) => [
        record.date,
        record.product,
        record.category,
        record.quantity,
        formatCurrency(record.price),
        formatCurrency(record.cost),
        formatCurrency(record.revenue),
        formatCurrency(record.profit),
      ]),

      theme: "grid",

      styles: {
        fontSize: 8,
      },

      headStyles: {
        fillColor: [37, 99, 235],
      },
    });

    doc.save("Business_Analytics_Report.pdf");
  };

  // Download Excel report
  const downloadExcelReport = () => {
    if (filteredSalesRecords.length === 0) {
      setError("No sales records available for Excel download.");
      return;
    }

    const excelData = filteredSalesRecords.map((record) => ({
      Date: record.date,
      Product: record.product,
      Category: record.category,
      Quantity: record.quantity,
      Price: record.price,
      Cost: record.cost,
      Revenue: record.revenue,
      TotalCost: record.total_cost,
      Profit: record.profit,
    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Sales Report"
    );

    XLSX.writeFile(
      workbook,
      "Business_Analytics_Report.xlsx"
    );
  };

  return (
    <div className="dashboard">
      {/* Dashboard Header */}
      <header className="dashboard-header">
        <h1>Business Analytics Dashboard</h1>

        <p>
          Upload your sales data and view business insights.
        </p>

        <span className={`status status-${status.toLowerCase()}`}>
  Upload Status: {status}
</span>
      </header>

      {/* CSV Upload Section */}
      <section className="upload-section">
        <h2>Upload Sales CSV</h2>

        <input
          type="file"
          accept=".csv"
          onChange={(e) => {
            setFile(e.target.files[0]);
            setError("");
          }}
        />

        <button onClick={handleUpload} disabled={loading}>
  {loading && <span className="upload-spinner"></span>}
  {loading ? "Processing..." : "Upload and Analyze"}
</button>

        {file && <p>Selected file: {file.name}</p>}

        {error && <p className="error">{error}</p>}
      </section>

      {/* Upload History Section */}
      <section className="chart-section">
        <h2>CSV Upload History</h2>

        <input
          type="text"
          placeholder="Search by filename..."
          value={historySearch}
          onChange={(e) => setHistorySearch(e.target.value)}
          className="history-search"


        />
        <button onClick={() => setHistorySearch("")}>
          Clear
        </button>
        <button
          onClick={fetchUploadHistory}
          disabled={historyLoading}
        >
          {historyLoading ? "Refreshing..." : "Refresh"}
        </button>

        {historyError && (
          <p className="error">{historyError}</p>
        )}

        <p>
          Showing {filteredHistory.length} of {uploadHistory.length} uploads
        </p>

        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Upload ID</th>
                <th>Filename</th>
                <th>Total Rows</th>
                <th>Valid Rows</th>
                <th>Invalid Rows</th>
                <th>Status</th>
                <th>Uploaded At</th>
                <th>Action</th>

              </tr>
            </thead>


            <tbody>
              {filteredHistory.length > 0 ? (
                filteredHistory.map((record) => (
                  <tr key={record.id}>
                    <td>{record.id}</td>

                    <td>{record.filename}</td>

                    <td>{record.total_rows}</td>

                    <td>{record.valid_rows}</td>

                    <td>{record.invalid_rows}</td>

                    {/* Upload Status */}
                    <td>
                      {record.invalid_rows === 0
                        ? "Valid"
                        : "Needs Review"}
                    </td>

                    <td>
                      {formatUploadDate(record.uploaded_at)}
                    </td>

                    {/* Delete Action */}
                    <td>
                      <button
                        onClick={() =>
                          handleDeleteHistory(record.id)
                        }
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8">
                    {historyLoading
                      ? "Loading upload history..."
                      : uploadHistory.length > 0
                        ? "No matching upload history found."
                        : "No upload history found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Analytics Dashboard */}
      {analytics && (
        <>
          {/* Date Filter Section */}
          <section className="upload-section">
            <h2>Filter Sales by Date</h2>

            <label>Start Date</label>

            <input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => setStartDate(e.target.value)}
            />

            <label>End Date</label>

            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
            />

            <button onClick={clearDateFilters}>
              Clear Date Filters
            </button>

            <p>
              Showing {filteredSalesRecords.length} of{" "}
              {salesRecords.length} sales records.
            </p>
          </section>

          {/* Summary Cards */}
          <section className="summary-cards">
            <div className="card">
              <h3>Total Revenue</h3>
              <p>{formatCurrency(totalRevenue)}</p>
            </div>

            <div className="card">
              <h3>Total Cost</h3>
              <p>{formatCurrency(totalCost)}</p>
            </div>

            <div className="card">
              <h3>Total Profit</h3>
              <p>{formatCurrency(totalProfit)}</p>
            </div>

            <div className="card">
              <h3>Best-Selling Product</h3>

              <p>
                {bestSellingProduct
                  ? bestSellingProduct.product
                  : "No Data"}
              </p>

              <small>
                {bestSellingProduct
                  ? `${bestSellingProduct.quantity} units sold`
                  : "No sales available"}
              </small>
            </div>

            <div className="card">
              <h3>Highest Revenue Category</h3>

              <p>
                {highestRevenueCategory
                  ? highestRevenueCategory.category
                  : "No Data"}
              </p>

              <small>
                {highestRevenueCategory
                  ? formatCurrency(
                    highestRevenueCategory.revenue
                  )
                  : "No revenue available"}
              </small>
            </div>

            <div className="card">
              <h3>Average Transaction Value</h3>
              <p>
                {formatCurrency(averageTransactionValue)}
              </p>
            </div>

            <div className="card">
              <h3>Products Sold</h3>
              <p>{totalProductsSold}</p>
            </div>

            <div className="card">
              <h3>Total Transactions</h3>
              <p>{totalTransactions}</p>
            </div>
          </section>

          {/* Category Revenue Chart */}
          <section className="chart-section">
            <h2>Category-wise Revenue</h2>

            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={categoryData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="category" />
                <YAxis />

                <Tooltip
                  formatter={(value) => formatCurrency(value)}
                />

                <Bar
                  dataKey="revenue"
                  fill="#2563eb"
                />
              </BarChart>
            </ResponsiveContainer>
          </section>

          {/* Date-wise Revenue Chart */}
          <section className="chart-section">
            <h2>Date-wise Revenue Trend</h2>

            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={dateRevenueData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />

                <Tooltip
                  formatter={(value) => formatCurrency(value)}
                />

                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#2563eb"
                  strokeWidth={3}
                />
              </LineChart>
            </ResponsiveContainer>
          </section>

          {/* Product Revenue Chart */}
          <section className="chart-section">
            <h2>Product-wise Revenue</h2>

            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={productData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="product" />
                <YAxis />

                <Tooltip
                  formatter={(value) => formatCurrency(value)}
                />

                <Bar
                  dataKey="revenue"
                  fill="#16a34a"
                />
              </BarChart>
            </ResponsiveContainer>
          </section>

          {/* Sales Data Table */}
          <section className="chart-section">
            <h2>Sales Data Records</h2>

            <button onClick={downloadReport}>
              Download Sales Report
            </button>

            <button onClick={downloadPDFReport}>
              Download PDF Report
            </button>

            <button onClick={downloadExcelReport}>
              Download Excel Report
            </button>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Quantity</th>
                    <th>Price</th>
                    <th>Cost</th>
                    <th>Revenue</th>
                    <th>Total Cost</th>
                    <th>Profit</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredSalesRecords.map((record, index) => (
                    <tr key={index}>
                      <td>{record.date}</td>
                      <td>{record.product}</td>
                      <td>{record.category}</td>
                      <td>{record.quantity}</td>
                      <td>{formatCurrency(record.price)}</td>
                      <td>{formatCurrency(record.cost)}</td>
                      <td>{formatCurrency(record.revenue)}</td>
                      <td>{formatCurrency(record.total_cost)}</td>
                      <td>{formatCurrency(record.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default App;
