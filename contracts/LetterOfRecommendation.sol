// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title Letter of Recommendation (LoR) registry
 * @notice Students are added, a recommendation can be requested for a student,
 *         and an authorized approver can approve it. The contract owner decides
 *         who is allowed to approve. All state lives on-chain.
 */
contract LetterOfRecommendation {
    enum Status { None, Requested, Approved }

    struct Student {
        string name;
        string course;
        string email;
        Status status;
        address approvedBy;
        bool exists;
    }

    address public owner;
    uint256 public studentCount;
    mapping(uint256 => Student) private students;
    mapping(address => bool) public authorizedApprovers;

    event StudentAdded(uint256 indexed id, string name);
    event RecommendationRequested(uint256 indexed id);
    event RecommendationApproved(uint256 indexed id, address indexed approver);
    event ApproverAuthorized(address indexed approver);
    event ApproverDeauthorized(address indexed approver);

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    modifier onlyAuthorized() {
        require(authorizedApprovers[msg.sender], "not authorized approver");
        _;
    }

    modifier studentExists(uint256 id) {
        require(students[id].exists, "student not found");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice Add a student. Returns the new student's id (ids start at 1).
    function addStudent(string calldata name, string calldata course, string calldata email)
        external
        returns (uint256)
    {
        require(bytes(name).length > 0, "name required");
        studentCount += 1;
        students[studentCount] = Student({
            name: name,
            course: course,
            email: email,
            status: Status.None,
            approvedBy: address(0),
            exists: true
        });
        emit StudentAdded(studentCount, name);
        return studentCount;
    }

    /// @notice Request a recommendation for a student.
    function requestRecommendation(uint256 studentId) external studentExists(studentId) {
        require(students[studentId].status == Status.None, "already requested/approved");
        students[studentId].status = Status.Requested;
        emit RecommendationRequested(studentId);
    }

    /// @notice Approve a requested recommendation (authorized approvers only).
    function approveRecommendation(uint256 studentId)
        external
        onlyAuthorized
        studentExists(studentId)
    {
        require(students[studentId].status == Status.Requested, "not in requested state");
        students[studentId].status = Status.Approved;
        students[studentId].approvedBy = msg.sender;
        emit RecommendationApproved(studentId, msg.sender);
    }

    /// @notice Read a student's details and recommendation status.
    function getStudent(uint256 studentId)
        external
        view
        studentExists(studentId)
        returns (string memory name, string memory course, string memory email,
                 Status status, address approvedBy)
    {
        Student storage s = students[studentId];
        return (s.name, s.course, s.email, s.status, s.approvedBy);
    }

    /// @notice Owner authorizes an address to approve recommendations.
    function authorizeApprover(address approver) external onlyOwner {
        authorizedApprovers[approver] = true;
        emit ApproverAuthorized(approver);
    }

    /// @notice Owner removes an approver's authorization.
    function deauthorizeApprover(address approver) external onlyOwner {
        authorizedApprovers[approver] = false;
        emit ApproverDeauthorized(approver);
    }
}
