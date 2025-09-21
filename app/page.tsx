"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import useSWR from "swr";
import {
  Layout,
  Typography,
  Space,
  Button,
  Card,
  Row,
  Col,
  Statistic,
  Table,
  Input,
  Tag,
  Divider,
  message,
  Spin,
} from "antd";
import {
  LoginOutlined,
  WalletOutlined,
  ReloadOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";

const { Header, Content } = Layout;
const { Title, Text } = Typography;

const API = process.env.NEXT_PUBLIC_API_URL!;
const fetcher = (url: string) =>
  fetch(url, { credentials: "include" }).then((r) => r.json());

function formatUSD(n?: number, dp = 2) {
  if (typeof n !== "number" || isNaN(n)) return "$0.00";
  return n.toLocaleString(undefined, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: dp,
  });
}
function formatNum(n?: number, dp = 4) {
  if (typeof n !== "number" || isNaN(n)) return "0";
  return n.toLocaleString(undefined, { maximumFractionDigits: dp });
}

function Sparkline({
  values = [],
  width = 110,
  height = 28,
}: {
  values?: number[];
  width?: number;
  height?: number;
}) {
  if (!values.length) return <svg width={width} height={height} />;
  const min = Math.min(...values),
    max = Math.max(...values);
  const norm = (v: number) =>
    max === min ? height / 2 : height - ((v - min) / (max - min)) * height;
  const step = width / Math.max(values.length - 1, 1);
  const d = values
    .map((v, i) => `${i === 0 ? "M" : "L"} ${i * step} ${norm(v)}`)
    .join(" ");
  return (
    <svg width={width} height={height} style={{ display: "block" }}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

export default function Home() {
  const [address, setAddress] = useState<string>();
  const [signedIn, setSignedIn] = useState(false);
  const [symbol, setSymbol] = useState("bitcoin");
  const [amount, setAmount] = useState("0.1");

  const [refreshing, setRefreshing] = useState(false);

  const { data, mutate, isLoading, error } = useSWR(
    signedIn ? `${API}/portfolio/me` : null,
    fetcher,
    { refreshInterval: 60_000 }
  );

  const rows = (data?.ok ? data.rows : []) as Array<{
    id: string;
    symbol: string;
    amount: number;
    price: number;
    value: number;
    series: number[];
    change: number;
  }>;
  const total = data?.ok ? (data.total as number) : 0;

  const avgPrice = useMemo(() => {
    if (!rows.length) return 0;
    const totalAmt = rows.reduce((a, r) => a + r.amount, 0);
    const totalVal = rows.reduce((a, r) => a + r.value, 0);
    return totalAmt ? totalVal / totalAmt : 0;
  }, [rows]);

  async function connect() {
    const eth = (window as any).ethereum;
    if (!eth) return message.warning("Please install MetaMask");
    const accounts = await eth.request({ method: "eth_requestAccounts" });
    setAddress(accounts[0]);
    message.success("Wallet connected");
  }

  async function signIn() {
    if (!address) return;
    const msg = `Login as ${address} at ${new Date().toISOString()}`;
    const provider = new ethers.BrowserProvider((window as any).ethereum);
    const signer = await provider.getSigner();
    const signature = await signer.signMessage(msg);

    const hide = message.loading({
      content: "Verifying signature…",
      key: "auth",
      duration: 0,
    });
    const res = await fetch(`${API}/auth/verify`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address, message: msg, signature }),
    });
    const json = await res.json();
    hide();
    if (json.ok) {
      setSignedIn(true);
      message.success({ content: "Signed in with wallet", key: "auth" });
      mutate();
    } else {
      message.error({ content: "Signature verification failed", key: "auth" });
    }
  }

  async function addHolding() {
    if (!signedIn) return message.info("Sign in first");
    if (!symbol?.trim() || !amount) return;
    const hide = message.loading({
      content: "Adding holding…",
      key: "add",
      duration: 0,
    });
    const res = await fetch(`${API}/portfolio/holdings`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symbol, amount }),
    });
    const json = await res.json();
    hide();
    if (json.ok) {
      message.success({ content: "Holding added", key: "add" });
      mutate();
    } else {
      message.error({ content: "Could not add holding", key: "add" });
    }
  }

  async function manualRefresh() {
    setRefreshing(true);
    const hide = message.loading({
      content: "Refreshing data…",
      key: "reload",
      duration: 0,
    });
    await mutate();
    hide();
    setRefreshing(false);
    message.success({ content: "Data refreshed", key: "reload" });
  }

  const columns = [
    {
      title: "Symbol",
      dataIndex: "symbol",
      key: "symbol",
      fixed: "left" as const,
      width: 140,
      render: (s: string, r: any) => (
        <Space size="small">
          <Tag style={{ marginInlineEnd: 0 }}>{s}</Tag>
          <Text type="secondary">{r?.id?.toUpperCase()}/USD</Text>
        </Space>
      ),
      sorter: (a: any, b: any) => a.symbol.localeCompare(b.symbol),
    },
    {
      title: "Price",
      dataIndex: "price",
      key: "price",
      align: "right" as const,
      width: 140,
      render: (p: number) => <Text strong>{formatUSD(p, 4)}</Text>,
      sorter: (a: any, b: any) => a.price - b.price,
    },
    {
      title: "24h",
      dataIndex: "change",
      key: "change",
      align: "right" as const,
      width: 120,
      render: (c: number) => (
        <Text type={c >= 0 ? "success" : "danger"}>
          {c >= 0 ? "+" : ""}
          {c.toFixed(2)}%
        </Text>
      ),
      sorter: (a: any, b: any) => a.change - b.change,
    },
    {
      title: "Spark",
      dataIndex: "series",
      key: "spark",
      width: 130,
      render: (series: number[]) => (
        <div
          style={{
            color:
              series.at(-1)! - series[0] >= 0 ? "var(--up)" : "var(--down)",
          }}
        >
          <Sparkline values={series} width={110} height={28} />
        </div>
      ),
    },
    {
      title: "Amount",
      dataIndex: "amount",
      key: "amount",
      align: "right" as const,
      width: 130,
      render: (a: number) => formatNum(a),
      sorter: (a: any, b: any) => a.amount - b.amount,
    },
    {
      title: "Value",
      dataIndex: "value",
      key: "value",
      align: "right" as const,
      width: 150,
      render: (v: number) => <Text strong>{formatUSD(v, 2)}</Text>,
      sorter: (a: any, b: any) => a.value - b.value,
    },
  ];

  return (
    <Layout style={{ minHeight: "100vh" }}>
      <Header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          gap: 16,
          background:
            "linear-gradient(90deg, rgba(20,22,28,1) 0%, rgba(25,27,35,1) 40%, rgba(34,36,46,1) 100%)",
        }}
      >
        <Title level={4} style={{ color: "#fff", margin: 0 }}>
          Web3 Portfolio
        </Title>
        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            gap: 8,
            alignItems: "center",
          }}
        >
          {!address ? (
            <Button icon={<WalletOutlined />} onClick={connect}>
              Connect Wallet
            </Button>
          ) : !signedIn ? (
            <Button type="primary" icon={<LoginOutlined />} onClick={signIn}>
              Sign In
            </Button>
          ) : (
            <>
              <Tag color="green">Signed in</Tag>
              <Button
                danger
                onClick={async () => {
                  const hide = message.loading({
                    content: "Signing out…",
                    key: "logout",
                    duration: 0,
                  });
                  await fetch(
                    `${process.env.NEXT_PUBLIC_API_URL}/auth/logout`,
                    {
                      method: "POST",
                      credentials: "include",
                    }
                  );
                  hide();
                  message.success({ content: "Signed out", key: "logout" });
                  setSignedIn(false);
                }}
              >
                Logout
              </Button>
            </>
          )}
          <Button
            icon={<ReloadOutlined />}
            loading={refreshing}
            onClick={manualRefresh}
          />
        </div>
      </Header>

      <Content
        style={{ padding: 24, maxWidth: 1200, margin: "0 auto", width: "100%" }}
      >
        <Row gutter={[16, 16]}>
          <Col xs={24} md={8}>
            <Card variant="outlined" className="kpi">
              <Statistic
                title="Total Equity"
                valueRender={() => <span>{formatUSD(total, 2)}</span>}
              />
            </Card>
          </Col>
          <Col xs={24} md={8}>
            <Card variant="outlined" className="kpi">
              <Statistic title="Holdings" value={rows.length} />
            </Card>
          </Col>
          <Col xs={24} md={8}>
            <Card variant="outlined" className="kpi">
              <Statistic
                title="Avg Price"
                valueRender={() => <span>{formatUSD(avgPrice, 4)}</span>}
              />
            </Card>
          </Col>
        </Row>

        <Divider style={{ margin: "16px 0" }} />

        <Card size="small" style={{ marginBottom: 16 }}>
          <Space.Compact style={{ width: "100%" }}>
            <Input
              prefix={<SearchOutlined />}
              placeholder="Add by CoinGecko ID (e.g., bitcoin, ethereum, solana)"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
            />
            <Input
              type="number"
              placeholder="Amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              style={{ maxWidth: 180 }}
            />
            <Button type="primary" icon={<PlusOutlined />} onClick={addHolding}>
              Add Holding
            </Button>
          </Space.Compact>
        </Card>

        <Spin spinning={isLoading} tip="Loading portfolio…">
          <Table
            size="middle"
            bordered
            sticky
            dataSource={rows}
            columns={columns}
            pagination={{ pageSize: 10, showSizeChanger: false }}
            rowKey="symbol"
            scroll={{ x: 900 }}
            tableLayout="auto"
          />
        </Spin>

        {(!rows || rows.length === 0) && !isLoading && (
          <Card style={{ marginTop: 16 }}>
            <Text type="secondary">
              Add a holding above (e.g., <b>bitcoin</b>) to populate your
              markets overview.
            </Text>
          </Card>
        )}

        {error && (
          <Card style={{ marginTop: 16 }} bordered={false}>
            <Text type="danger">Failed to load data</Text>
          </Card>
        )}
      </Content>
    </Layout>
  );
}
